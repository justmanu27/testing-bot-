import re
import traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from difflib import SequenceMatcher
from typing import List, Optional, Union

from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.suite_runs import (
    compute_failure_categories,
    delete_suite_run_concurrency_limit,
)
from src.core.utils import (
    clean_replayed_elapsed_seconds_separated,
    get_evaluation_framework,
    get_expected_questions_from_replay_json,
    has_viewer_permissions,
    make_agnostic_llm_request,
    parse_conversation_dict_from_html,
    restructure_conversation_json,
    send_alert,
)
from src.db import with_db_session
from src.models.api_schema import (
    EvaluationCloudErrorRequest,
    EvaluationCreateRequest,
    EvaluationReadResponse,
    EvaluationRebaselineRequest,
    InvalidPermissionsResponse,
    NotFoundResponse,
)
from src.models.db_schema import (
    Baseline,
    Bot,
    Environment,
    Evaluation,
    EvaluationFramework,
    EvaluationRecord,
    SubEvaluation,
    Suite,
    SuiteRun,
    Test,
    TestRun,
    Variant,
    VariantRun,
)
from src.models.enums import InteractionTypeEnum, RunStatusEnum
from src.models.llm_evals import (
    EvaluationFrameworkApplication,
    EvaluationFrameworkStep,
    FailureSummary,
    HTMLParseGuide,
    ParseResponse,
    ProblematicSnippets,
)
from src.settings import logger
from src.utils import (
    generate_failure_snippets_prompt,
    get_apply_evaluation_framework_prompt,
    get_summarize_failure_prompt,
)


def apply_evaluation_framework(
    evaluation_framework: EvaluationFramework,
    evaluation_conversation: dict,
    baseline_conversation: Optional[dict] = None,
    policy_snippet: Optional[str] = None,
) -> EvaluationFrameworkApplication:
    def _clean_conversation(conversation: dict):
        # remove all asterisks, newlines, and tabs (escaped or not)
        to_remove = ["*", "-"]
        escape_sequences = ["\n", "\t", "\r"]
        escaped_sequences = ["\\n", "\\t", "\\r"]

        messages = conversation.get("messages", [])
        for message in messages:
            if not isinstance(message, dict):
                continue
            content: str = message.get("content", "")
            for char in to_remove:
                content = content.replace(char, "")
            for seq in escape_sequences:
                content = content.replace(seq, " ")
            for seq in escaped_sequences:
                content = content.replace(seq, " ")
            # replace multiple whitespace characters with a single space
            content = re.sub(r"\s+", " ", content)
            content = content.strip()
            message["content"] = content
        return conversation

    # clean the two conversations
    evaluation_conversation = _clean_conversation(evaluation_conversation)
    if baseline_conversation:
        baseline_conversation = _clean_conversation(baseline_conversation)

        # calculate similarity scores for the baseline and evaluation messages
        similarity_scores = []
        for i, message in enumerate(evaluation_conversation.get("messages", [])):
            if message.get("role") == "user":
                continue
            evaluation_message = message.get("content", "")
            baseline_messages = baseline_conversation.get("messages", [])
            if len(baseline_messages) <= i:
                baseline_message = ""
            else:
                baseline_message = baseline_messages[i].get("content", "")
            # if they are the same, continue
            if evaluation_message == baseline_message:
                similarity_scores.append(100)
                continue

            # character level similarity
            char_matcher = SequenceMatcher(None, evaluation_message, baseline_message)
            char_similarity = char_matcher.ratio()
            # tokens level similarity for word-level changes
            tokens_e = evaluation_message.split()
            tokens_b = baseline_message.split()

            # handle case where one or both are empty after tokenization
            if not tokens_e and not tokens_b:
                token_similarity = 1
            elif not tokens_e or not tokens_b:
                token_similarity = 0
            else:
                token_matcher = SequenceMatcher(None, tokens_e, tokens_b)
                token_similarity = token_matcher.ratio()

            # combine the two similarities (weighted average to token similarity)
            final_similarity = (char_similarity * 0.3) + (token_similarity * 0.7)
            final_percentage = final_similarity * 100
            similarity_scores.append(final_percentage)

        # calculate the average similarity
        if len(similarity_scores) > 0:
            average_similarity = sum(similarity_scores) / len(similarity_scores)
        else:
            average_similarity = 0

        # TODO: maybe some routing based on scores?

        # if the average similarity is 100, we can instantly return a pass
        if average_similarity == 100:
            return EvaluationFrameworkApplication(
                step_applications=[],
                final_summary=(
                    "The Evaluation and Baseline conversation responses were identical, and therefore pass the test."
                ),
                pass_evaluation=True,
            )

    # format the evaluation framework
    user_content = evaluation_framework.content
    user_content += "\nEvaluation Framework Steps:"

    # for now, add the first step is checking for missing responses or errors
    user_content += (
        "\n0) **Check for missing responses or errors**: Check the chatbot responses and see if any responses are"
        " empty, a response is cut-off, or if they contain some sort of error signifying that the chatbot ran into"
        " an unexpected technical issue. If any of these are the case, then the test should automatically fail."
        " If this step fails it should override all other reasons and be listed in the final summary as to why"
        " the test failed (do not list any other reasons)."
    )

    for i, step in enumerate(evaluation_framework.steps):
        step = EvaluationFrameworkStep.model_validate(step)
        user_content += f"\n{i+1}) **{step.step_name}**: {step.instructions}"

    user_content += f"\n\nThe conversation to evaluate: {evaluation_conversation}"

    if baseline_conversation:
        user_content += f"\n\nThe baseline conversation: {baseline_conversation}"

    # TODO: add policy snippet

    messages = [
        {"role": "system", "content": get_apply_evaluation_framework_prompt()},
        {"role": "user", "content": user_content},
    ]

    # first make a request with gemini 3 flash (fast)
    response: EvaluationFrameworkApplication = make_agnostic_llm_request(
        messages, EvaluationFrameworkApplication, "gemini", "gemini-3-flash-preview"
    )

    # if it didn't pass, make a request with gpt-5-mini to double check
    if not response.pass_evaluation:
        double_check: EvaluationFrameworkApplication = make_agnostic_llm_request(
            messages, EvaluationFrameworkApplication, "openai", "gpt-5-mini"
        )

        # if the double check passed (meaning the two models disagreed), settle with gpt-5.2 (reasoning)
        if double_check.pass_evaluation:
            response: EvaluationFrameworkApplication = make_agnostic_llm_request(
                messages, EvaluationFrameworkApplication, "openai", "gpt-5.2"
            )

    return response


def set_flagged_language_evaluations(test_run: TestRun, db_session: Session) -> None:
    """
    Goes through all Evaluations in the TestRun and sets the flagged_language_evaluation
    for the EvaluationRecord if applicable.
    """
    # get the primary variant for the test run
    primary_variant = db_session.exec(
        select(Variant).where(Variant.test_id == test_run.test_id).order_by(Variant.created_at.asc())
    ).first()

    has_primary_passed = False

    # check if any variants with the primary variant langauge passed
    for variant_run in test_run.variant_runs:
        # if not primary language, skip
        if variant_run.variant.language != primary_variant.language:
            continue
        for evaluation in variant_run.evaluations:
            if evaluation.status == RunStatusEnum.PASS:
                has_primary_passed = True
                break
        # break out if passed already
        if has_primary_passed:
            break

    # go through all other evaluations and mark failed evaluations as flagged_language_evaluation
    # if not in the same language as the primary variant
    for variant_run in test_run.variant_runs:
        # if same language as primary, skip
        if variant_run.variant.language == primary_variant.language:
            continue

        for evaluation in variant_run.evaluations:
            if evaluation.status == RunStatusEnum.FAIL:
                get_record = db_session.exec(
                    select(EvaluationRecord).where(EvaluationRecord.evaluation_id == evaluation.id)
                ).first()
                if get_record:
                    get_record.flagged_language_evaluation = True

    db_session.commit()


def create_evaluation_record(evaluation: Evaluation, actor: dict, db_session: Session) -> None:
    variant_run: VariantRun = evaluation.variant_run
    test_run: TestRun = variant_run.test_run
    suite_run: SuiteRun | None = test_run.suite_run
    test: Test = test_run.test
    variant: Variant = variant_run.variant
    suite: Suite = test.suite

    if suite_run:
        suite_run_id = suite_run.id
        concurrency_limit = suite_run.concurrency_limit
        execution_environment = suite_run.execution_environment
    else:
        suite_run_id = None
        concurrency_limit = None
        execution_environment = None

    record = EvaluationRecord(
        evaluation_id=evaluation.id,
        variant_run_id=variant_run.id,
        test_run_id=test_run.id,
        suite_run_id=suite_run_id,
        test_id=test.id,
        variant_id=variant.id,
        suite_id=suite.id,
        environment_id=test_run.environment_id,
        bot_id=suite.bot_id,
        organization_id=actor.get("org_id"),
        user_id=actor.get("id"),
        evaluation_framework_id=evaluation.evaluation_framework_id,
        sub_evaluations=[sub_evaluation.model_dump() for sub_evaluation in evaluation.sub_evaluations],
        initiation_type=evaluation.initiation_type,
        html_blob=evaluation.html_blob,
        conversation_json=evaluation.conversation_json,
        interaction_type=evaluation.interaction_type,
        transcript_recording_id=evaluation.transcript_recording_id,
        status=evaluation.status,
        status_info=evaluation.status_info,
        pass_baseline_id=evaluation.pass_baseline_id,
        completed_at=evaluation.completed_at,
        replayed_elapsed_seconds=evaluation.replayed_elapsed_seconds,
        replayed_elapsed_seconds_separated=evaluation.replayed_elapsed_seconds_separated,
        created_at=evaluation.created_at,
        created_by=evaluation.created_by,
        last_updated_at=evaluation.last_updated_at,
        last_updated_by=evaluation.last_updated_by,
        language=variant.language,
        concurrency_limit=concurrency_limit,
        execution_environment=execution_environment,
        flagged_language_evaluation=False,
    )

    db_session.add(record)
    db_session.commit()


@with_db_session
def evaluation_cloud_error(
    request: EvaluationCloudErrorRequest, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, EvaluationReadResponse]:
    # create a new evaluation, with status as error
    variant_run: VariantRun = db_session.get(VariantRun, request.variant_run_id)
    if not variant_run:
        return NotFoundResponse(VariantRun)
    if not has_viewer_permissions(actor, variant_run.test_run.environment.bot):
        return InvalidPermissionsResponse()

    new_evaluation = Evaluation(
        variant_run_id=request.variant_run_id,
        status=RunStatusEnum.ERROR,
        status_info=request.message,
        created_by=actor.get("id"),
        last_updated_by=actor.get("id"),
        html_blob="",
        replayed_elapsed_seconds=0,
        initiation_type=request.initiation_type,
    )
    db_session.add(new_evaluation)
    db_session.commit()
    db_session.refresh(new_evaluation)

    # bubble up the evaluation
    bubble_up_evaluation(new_evaluation, db_session)

    return EvaluationReadResponse.model_validate(new_evaluation)


def summarize_failure_reasons(
    failure_reasons: list, re_bubble: bool = False, db_session: Optional[Session] = None
) -> str:
    if len(failure_reasons) == 0:
        raise ValueError("No failure reasons provided")

    if re_bubble and db_session:
        # immediately commit changes for bubble up to prevent race condition
        db_session.commit()

    # If only one failure reason, no need to summarize
    if len(failure_reasons) == 1:
        return failure_reasons[0]

    messages = [
        {
            "role": "system",
            "content": get_summarize_failure_prompt(),
        },
        {
            "role": "user",
            "content": str(failure_reasons),
        },
    ]
    response: FailureSummary = make_agnostic_llm_request(messages, FailureSummary)

    return response.summary


def get_failure_snippets(
    evaluation_conversation: dict,
    failure_reason: str,
    baseline_conversation: Optional[dict] = None,
) -> ProblematicSnippets:
    user_prompt = f"Evaluation Conversation: {evaluation_conversation}\n\nFailure Reason: {failure_reason}"

    if baseline_conversation:
        user_prompt = (
            f"Evaluation Conversation: {evaluation_conversation}\n\nBaseline Conversation:"
            f" {baseline_conversation}\n\nFailure Reason: {failure_reason}"
        )

    messages = [
        {"role": "system", "content": generate_failure_snippets_prompt()},
        {
            "role": "user",
            "content": user_prompt,
        },
    ]
    return make_agnostic_llm_request(messages, ProblematicSnippets, "openai", "gpt-5.2")


def update_status_info_completion(variant_run: VariantRun, test_run: TestRun, test: Test) -> None:
    """
    We only need to calculate the completion rate for the parent objects
    and we can assume that the completion rate for siblings at each step
    are calculated correctly
    """
    # calculate completion rate for variant run
    expected_evals_per_variant = test.iteration_count
    completion = 0
    for eval in variant_run.evaluations:
        if eval.status not in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
            completion += 1

    variant_run.status_info = f"{completion/expected_evals_per_variant:.2f}"

    expected_variant_runs_per_test_run = test.variant_count
    completion = 0
    for variant_run in test_run.variant_runs:
        if variant_run.status not in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
            completion += 1
        elif variant_run.status_info:
            completion += float(variant_run.status_info)

    test_run.status_info = f"{completion/expected_variant_runs_per_test_run:.2f}"

    # if there is a suite run, update that status as well. Otherwise, we are done
    if test_run.suite_run is None:
        return

    suite_run: SuiteRun = test_run.suite_run

    expected_test_runs_per_suite_run = len([test for test in suite_run.suite.tests if test.full_run_enabled])
    completion = 0
    for test_run in suite_run.test_runs:
        if test_run.status not in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
            completion += 1
        elif test_run.status_info:
            completion += float(test_run.status_info)

    suite_run.status_info = f"{completion/expected_test_runs_per_suite_run:.2f}"


def bubble_up_evaluation(evaluation: Evaluation, db_session: Session, re_bubble: bool = False) -> None:
    try:
        get_variant_run: VariantRun = evaluation.variant_run
        get_test_run: TestRun = get_variant_run.test_run
        get_suite_run: SuiteRun = get_test_run.suite_run
        get_test: Test = get_test_run.test

        if get_suite_run:
            # Set to 0 if not set
            if get_suite_run.completed_evaluations is None:
                get_suite_run.completed_evaluations = 0
            if get_suite_run.total_evaluations is None:
                get_suite_run.total_evaluations = 0

            get_suite_run.completed_evaluations += 1

        # Update the status_info completion float and completed_evaluations
        update_status_info_completion(get_variant_run, get_test_run, get_test)
        db_session.commit()

        # ----- Bubble up evaluation ----- #
        evaluation_pr_dist = []  # pr_dist = pass rate distrubution
        evaluation_res_dist = []  # res_dist = replayed elapsed seconds distribution
        evaluation_failure_reasons = []
        evaluation_error_reasons = []

        completed_evals = 0
        evals_stopped = 0

        for evaluation in get_variant_run.evaluations:
            if evaluation.status in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
                # if re-bubbling, refresh and double check
                if re_bubble:
                    db_session.refresh(evaluation)
                    if evaluation.status not in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
                        continue
                # Return early if any evaluation is still running, can't bubble up yet
                return
            elif evaluation.status == RunStatusEnum.PASS:
                evaluation_pr_dist.append(1)
            elif evaluation.status == RunStatusEnum.FAIL:
                evaluation_pr_dist.append(0)
                evaluation_failure_reasons.append(evaluation.status_info)
            elif evaluation.status == RunStatusEnum.ERROR:
                evaluation_pr_dist.append(0)
                evaluation_error_reasons.append(evaluation.status_info)
            elif evaluation.status == RunStatusEnum.STOPPED:
                evals_stopped += 1

            evaluation_res_dist.append(evaluation.replayed_elapsed_seconds)
            completed_evals += 1

        # If not all evals completed, return early (skip if re-bubbling)
        if completed_evals < get_test.iteration_count and not re_bubble:
            return

        logger.info(f"All evaluations completed for variant_run {get_variant_run.id}, bubbling up")

        # If here, means all evaluations are complete
        # We can update variant_run as complete with information

        # Calculate pass rate and average res
        if len(evaluation_pr_dist) > 0:
            get_variant_run.pass_rate = sum(evaluation_pr_dist) / len(evaluation_pr_dist)
        else:
            get_variant_run.pass_rate = 0

        if len(evaluation_res_dist) > 0:
            get_variant_run.average_replayed_elapsed_seconds = sum(evaluation_res_dist) / len(evaluation_res_dist)
        else:
            get_variant_run.average_replayed_elapsed_seconds = 0

        # if all evaluations errored, set the status to error
        if len(evaluation_error_reasons) > 0 and len(evaluation_error_reasons) == completed_evals:
            get_variant_run.status = RunStatusEnum.ERROR
            get_variant_run.status_info = summarize_failure_reasons(evaluation_error_reasons, re_bubble, db_session)

        # if all evaluation are stopped, set the status to stopped
        elif evals_stopped == completed_evals:
            get_variant_run.status = RunStatusEnum.STOPPED
            get_variant_run.status_info = "Stopped by user."

        # All evaluations passed for this variant
        elif get_variant_run.pass_rate == 1:
            get_variant_run.status = RunStatusEnum.PASS
            get_variant_run.status_info = None

        # All evaluations failed for this variant
        elif get_variant_run.pass_rate == 0:
            get_variant_run.status = RunStatusEnum.FAIL
            if len(evaluation_failure_reasons) > 0:
                get_variant_run.status_info = summarize_failure_reasons(
                    evaluation_failure_reasons, re_bubble, db_session
                )

        # Mixed results
        else:
            get_variant_run.status = RunStatusEnum.MIXED
            if len(evaluation_failure_reasons) > 0 or len(evaluation_error_reasons) > 0:
                get_variant_run.status_info = summarize_failure_reasons(
                    evaluation_failure_reasons + evaluation_error_reasons, re_bubble, db_session
                )

        if not re_bubble:
            get_variant_run.completed_at = datetime.now(timezone.utc)
        db_session.commit()

        # ----- Bubble up variant run ----- #
        variant_runs_pr_dist = []  # pr_dist = pass rate distrubution
        variant_runs_res_dist = []  # res_dist = replayed elapsed seconds distribution
        variant_runs_failure_reasons = []
        variant_runs_error_reasons = []

        completed_variants = 0
        variants_stopped = 0

        for variant_run in get_test_run.variant_runs:
            if variant_run.status in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
                # if re-bubbling, refresh and double check
                if re_bubble:
                    db_session.refresh(evaluation)
                    if variant_run.status not in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
                        continue
                # Return early if any variant run is still running, can't bubble up yet
                return
            elif variant_run.status == RunStatusEnum.PASS:
                variant_runs_pr_dist.append(1)
            elif variant_run.status == RunStatusEnum.FAIL:
                variant_runs_pr_dist.append(0)
                variant_runs_failure_reasons.append(variant_run.status_info)
            elif variant_run.status == RunStatusEnum.MIXED:
                variant_runs_pr_dist.append(variant_run.pass_rate)
                variant_runs_failure_reasons.append(variant_run.status_info)
            elif variant_run.status == RunStatusEnum.ERROR:
                variant_runs_pr_dist.append(0)
                variant_runs_error_reasons.append(variant_run.status_info)
            elif variant_run.status == RunStatusEnum.STOPPED:
                variants_stopped += 1
                completed_variants += 1
                continue

            if variant_run.average_replayed_elapsed_seconds is not None:
                variant_runs_res_dist.append(variant_run.average_replayed_elapsed_seconds)
            completed_variants += 1

        # If not all variants completed, return early (skip if re-bubbling)
        if completed_variants < get_test.variant_count and not re_bubble:
            return

        logger.info(f"All variants completed for test_run {get_test_run.id}, bubbling up")

        # If here, means all variant runs are complete
        # We can update test_run as complete with information

        # Calculate pass rate and average res
        if len(variant_runs_pr_dist) > 0:
            get_test_run.pass_rate = sum(variant_runs_pr_dist) / len(variant_runs_pr_dist)
        else:
            get_test_run.pass_rate = 0

        if len(variant_runs_res_dist) > 0:
            get_test_run.average_replayed_elapsed_seconds = sum(variant_runs_res_dist) / len(variant_runs_res_dist)
        else:
            get_test_run.average_replayed_elapsed_seconds = 0

        if len(variant_runs_error_reasons) > 0 and len(variant_runs_error_reasons) == completed_variants:
            get_test_run.status = RunStatusEnum.ERROR
            get_test_run.status_info = summarize_failure_reasons(variant_runs_error_reasons, re_bubble, db_session)

        # Check that all variant runs werent stopped
        elif variants_stopped == completed_variants:
            get_test_run.status = RunStatusEnum.STOPPED
            get_test_run.status_info = "Stopped by user."

        # Perfect pass rate
        elif get_test_run.pass_rate == 1:
            get_test_run.status = RunStatusEnum.PASS
            get_test_run.status_info = None

        # Perfect fail rate
        elif get_test_run.pass_rate == 0:
            get_test_run.status = RunStatusEnum.FAIL
            if len(variant_runs_failure_reasons) > 0:
                get_test_run.status_info = summarize_failure_reasons(
                    variant_runs_failure_reasons, re_bubble, db_session
                )

        # Mixed results
        else:
            get_test_run.status = RunStatusEnum.MIXED
            if len(variant_runs_failure_reasons) > 0 or len(variant_runs_error_reasons) > 0:
                get_test_run.status_info = summarize_failure_reasons(
                    variant_runs_failure_reasons + variant_runs_error_reasons, re_bubble, db_session
                )

        if not re_bubble:
            get_test_run.completed_at = datetime.now(timezone.utc)
        db_session.commit()

        # Return if not a part of a suite run
        if get_suite_run is None:
            return

        # ----- Bubble up test run ----- #
        test_runs_pr_dist = []  # pr_dist = pass rate distrubution
        test_runs_res_dist = []  # res_dist = replayed elapsed seconds distribution
        test_runs_failure_reasons = []
        test_runs_error_reasons = []

        completed_tests = 0
        tests_stopped = 0

        total_expected_test_runs = len([test for test in get_suite_run.suite.tests if test.full_run_enabled])

        for test_run in get_suite_run.test_runs:
            if test_run.status in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
                # if re-bubbling, refresh and double check
                if re_bubble:
                    db_session.refresh(test_run)
                    if test_run.status not in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
                        continue
                # Return early if any test run is still running, can't bubble up yet
                return
            elif test_run.status == RunStatusEnum.STOPPED:
                tests_stopped += 1
                completed_tests += 1
                continue
            elif test_run.status == RunStatusEnum.PASS:
                test_runs_pr_dist.append(1)
            elif test_run.status == RunStatusEnum.FAIL:
                test_runs_pr_dist.append(0)
                test_runs_failure_reasons.append(test_run.status_info)
            elif test_run.status == RunStatusEnum.MIXED:
                test_runs_pr_dist.append(test_run.pass_rate)
                test_runs_failure_reasons.append(test_run.status_info)
            elif test_run.status == RunStatusEnum.ERROR:
                test_runs_pr_dist.append(0)
                test_runs_error_reasons.append(test_run.status_info)

            if test_run.average_replayed_elapsed_seconds is not None:
                test_runs_res_dist.append(test_run.average_replayed_elapsed_seconds)
            completed_tests += 1

        # If not all tests completed, return early (skip if re-bubbling)
        if completed_tests < total_expected_test_runs and not re_bubble:
            return

        logger.info(f"All test runs completed for suite_run {get_suite_run.id}, bubbling up")

        # If here, means all test runs are complete
        # We can update suite run as complete with information

        # Calculate pass rate and average res
        if len(test_runs_pr_dist) > 0:
            get_suite_run.pass_rate = sum(test_runs_pr_dist) / len(test_runs_pr_dist)
        else:
            get_suite_run.pass_rate = 0

        if len(test_runs_res_dist) > 0:
            get_suite_run.average_replayed_elapsed_seconds = sum(test_runs_res_dist) / len(test_runs_res_dist)
        else:
            get_suite_run.average_replayed_elapsed_seconds = 0

        if len(test_runs_error_reasons) > 0 and len(test_runs_error_reasons) == total_expected_test_runs:
            get_suite_run.status = RunStatusEnum.ERROR
            get_suite_run.status_info = summarize_failure_reasons(test_runs_error_reasons, re_bubble, db_session)

        # Check that all test runs werent stopped
        elif tests_stopped == total_expected_test_runs:
            get_suite_run.status = RunStatusEnum.STOPPED
            get_suite_run.status_info = "Stopped by user."

        # Perfect pass rate
        elif get_suite_run.pass_rate == 1:
            get_suite_run.status = RunStatusEnum.PASS
            get_suite_run.status_info = None

        # Perfect fail rate
        elif get_suite_run.pass_rate == 0:
            get_suite_run.status = RunStatusEnum.FAIL
            if len(test_runs_failure_reasons) > 0:
                get_suite_run.status_info = summarize_failure_reasons(test_runs_failure_reasons, re_bubble, db_session)

        # Mixed results
        else:
            get_suite_run.status = RunStatusEnum.MIXED
            if len(test_runs_failure_reasons) > 0 or len(test_runs_error_reasons) > 0:
                get_suite_run.status_info = summarize_failure_reasons(
                    test_runs_failure_reasons + test_runs_error_reasons, re_bubble, db_session
                )

        if not re_bubble:
            get_suite_run.completed_at = datetime.now(timezone.utc)

        if get_suite_run.total_evaluations is not None:
            get_suite_run.completed_evaluations = get_suite_run.total_evaluations
        elif get_suite_run.completed_evaluations is not None:
            get_suite_run.total_evaluations = get_suite_run.completed_evaluations

        db_session.commit()

        # delete suite run concurrency limit
        delete_suite_run_concurrency_limit(get_suite_run)

        # compute the failure categories
        compute_failure_categories(get_suite_run, db_session)

        # set the flagged language evaluations
        for test_run in get_suite_run.test_runs:
            set_flagged_language_evaluations(test_run, db_session)

    except Exception as e:
        if get_suite_run:
            logger.exception(f"Error bubbling up evaluation for suite run {get_suite_run.id}: {e}")
            send_alert(
                f"<!channel> Error bubbling up evaluation for suite run {get_suite_run.id}: {e}"
                f"\n\n```{traceback.format_exc()}```"
            )
        else:
            logger.exception(f"Error bubbling up evaluation: {e}")
            send_alert(f"<!channel> Error bubbling up evaluation: {e}\n\n```{traceback.format_exc()}```")


@with_db_session
def with_db_session_evaluate_conversation(evaluation_id: str, actor: dict, db_session: Session) -> None:
    return evaluate_conversation(evaluation_id, actor, db_session)


def evaluate_conversation(evaluation_id: str, actor: dict, db_session: Session) -> None:
    logger.info(f"Starting evaluation for evaluation_id: {evaluation_id}")

    # get objects from request
    get_evaluation: Evaluation = db_session.get(Evaluation, evaluation_id)
    get_variant_run: VariantRun = get_evaluation.variant_run
    get_test_run: TestRun = get_variant_run.test_run

    try:
        # If test run/variant_run stopped, early exit
        if get_variant_run.status == RunStatusEnum.STOPPED:
            get_evaluation.status = RunStatusEnum.STOPPED
            get_evaluation.status_info = "Stopped by user."
            get_evaluation.completed_at = datetime.now(timezone.utc)
            db_session.commit()

            bubble_up_evaluation(get_evaluation, db_session)
            return

        if get_test_run.status == RunStatusEnum.STOPPED:
            get_evaluation.status = RunStatusEnum.STOPPED
            get_evaluation.status_info = "Stopped by user."
            get_evaluation.completed_at = datetime.now(timezone.utc)
            db_session.commit()

            bubble_up_evaluation(get_evaluation, db_session)
            return

        # This inner function stores all logic for actual evaluation
        # It is structured in this way to allow for post-processing below
        # Where we can update/bubble up completed runs and check if a full test/suite run is complete
        inner_evaluate_conversation(get_evaluation, actor, db_session)
        logger.info("Completed inner evaluate function")
        db_session.commit()

        # Clean the replayed_elapsed_seconds_separated field
        clean_replayed_elapsed_seconds_separated(get_evaluation, db_session)

        bubble_up_evaluation(get_evaluation, db_session)

        # create the record object for the evaluation
        create_evaluation_record(get_evaluation, actor, db_session)

    except Exception as e:
        # Set evaluation status to error
        get_evaluation.status = RunStatusEnum.ERROR
        get_evaluation.status_info = (
            "We ran into an unexpected issue while evaluating the conversation. Our team has been"
            " notified and we will look into the issue. Please try again, or contact support if"
            " the problem persists."
        )
        get_evaluation.completed_at = datetime.now(timezone.utc)
        db_session.commit()

        bubble_up_evaluation(get_evaluation, db_session)

        send_alert(
            f"<!channel> Error with evaluation: {evaluation_id} | {e}\n\n"
            + f"Actor: {actor}"
            + f"\n\n```{traceback.format_exc()}```"
        )
        logger.exception(f"Error during evaluation for evaluation_id: {evaluation_id} | {e}")
        logger.exception(traceback.format_exc())
        raise e


def inner_evaluate_conversation(get_evaluation: Evaluation, actor: dict, db_session: Session) -> None:
    logger.info("Starting inner evaluation function")
    get_variant_run: VariantRun = get_evaluation.variant_run
    get_variant: Variant = get_variant_run.variant
    get_test_run: TestRun = get_variant_run.test_run
    get_test: Test = get_test_run.test
    get_baselines = get_test.baselines
    get_suite: Suite = get_test.suite
    get_bot: Bot = get_suite.bot
    get_environment: Environment = get_test_run.environment

    # if from HTML, then we should parse from HTML
    if get_evaluation.interaction_type == InteractionTypeEnum.CHAT:
        if get_environment.html_guide:
            html_guide = HTMLParseGuide.model_validate(get_environment.html_guide)
        else:
            html_guide = None

        # get the keyboard input from the variant
        variant: Variant = get_variant_run.variant
        expected_questions = get_expected_questions_from_replay_json(variant.replay_json)

        # Get the conversation from the html_blob
        parse_response: ParseResponse = parse_conversation_dict_from_html(
            get_evaluation.html_blob, expected_questions, html_guide
        )
        c = restructure_conversation_json(parse_response.conversation)
        get_evaluation.conversation_json = c.model_dump()

        get_environment.html_guide = parse_response.html_guide.model_dump()
        get_evaluation.cleaned_html = parse_response.cleaned_html

    # if from phone, then we know the conversation already exists
    if get_evaluation.interaction_type == InteractionTypeEnum.PHONE:
        pass

    # if baselines are enabled
    if get_suite.default_baselines_enabled:
        # remove any baselines with empty messages
        for baseline in get_baselines:
            if not baseline.conversation_json:
                db_session.delete(baseline)
                continue

            if len(baseline.conversation_json.get("messages", [])) == 0 or not baseline.conversation_json.get(
                "has_user_questions"
            ):
                db_session.delete(baseline)

        db_session.commit()
        db_session.refresh(get_test)
        get_baselines = get_test.baselines

        # if no baselines in test, set the Test's first Baseline as this Evaluation
        if len(get_baselines) == 0:
            # Create a new Baseline
            new_baseline = Baseline(
                test_id=get_test.id,
                name="Automatic Baseline",
                html_blob=get_evaluation.html_blob,
                language=get_variant.language,
                conversation_json=get_evaluation.conversation_json,
                created_by=get_evaluation.created_by,
                last_updated_by=get_evaluation.last_updated_by,
            )
            db_session.add(new_baseline)
            db_session.commit()
            db_session.refresh(new_baseline)

            # automatically pass the evaluation
            sub_evaluation = SubEvaluation(
                evaluation_id=get_evaluation.id,
                baseline_id=new_baseline.id,
                status=RunStatusEnum.PASS,
                status_info="Automatically Passed as Test's first Baseline was created from this Evaluation.",
                differences=[],
            )
            db_session.add(sub_evaluation)

            # Update evaluation and return from function
            get_evaluation.pass_baseline_id = new_baseline.id
            get_evaluation.status = RunStatusEnum.PASS
            get_evaluation.status_info = (
                "Automatically Passed as Test's first Baseline was created from this Evaluation."
            )
            get_evaluation.completed_at = datetime.now(timezone.utc)
            return

        # get the primary variant
        primary_variant = sorted(get_test.variants, key=lambda v: v.created_at)[0]

        # if only one baseline in the test
        # and language for that baseline is not primary but this one is
        # and if that baseline is an automatic baseline
        if (
            len(get_baselines) == 1
            and get_baselines[0].language != primary_variant.language
            and get_variant.language == primary_variant.language
            and get_baselines[0].name == "Automatic Baseline"
        ):
            automatic_baseline = get_baselines[0]

            # update the baseline with the new language data, set evaluation to pass
            automatic_baseline.language = get_variant.language
            automatic_baseline.conversation_json = get_evaluation.conversation_json
            automatic_baseline.html_blob = get_evaluation.html_blob
            automatic_baseline.last_updated_at = datetime.now(timezone.utc)

            # automatically pass the evaluation
            sub_evaluation = SubEvaluation(
                evaluation_id=get_evaluation.id,
                baseline_id=automatic_baseline.id,
                status=RunStatusEnum.PASS,
                status_info="Automatically Passed as Test's first Baseline was created from this Evaluation.",
                differences=[],
            )
            db_session.add(sub_evaluation)

            # Update evaluation and return from function
            get_evaluation.pass_baseline_id = automatic_baseline.id
            get_evaluation.status = RunStatusEnum.PASS
            get_evaluation.status_info = (
                "Automatically Passed as Test's first Baseline was created from this Evaluation."
            )
            get_evaluation.completed_at = datetime.now(timezone.utc)
            return

    # If here, we can assume either Baselines exist or are disabled

    # Check for cases where we couldn't get the conversation
    if not get_evaluation.conversation_json.get("has_user_questions"):
        get_evaluation.status = RunStatusEnum.ERROR
        get_evaluation.completed_at = datetime.now(timezone.utc)
        get_evaluation.status_info = (
            f"{get_bot.name} Error Message: "
            f"**{get_evaluation.conversation_json.get('content_if_no_user_questions')}** "
            "Please attempt to manually replay this Test and monitor that it acts as expected."
        )
        return

    # get the currently active evaluation framework
    evaluation_framework = get_evaluation_framework(get_suite, actor, db_session)
    get_evaluation.evaluation_framework = evaluation_framework

    # For evaluations against baselines
    if get_baselines and get_suite.default_baselines_enabled:
        # store failure reasons across multiple baselines
        baseline_failure_reasons = []

        # for each baseline in the test
        for baseline in get_baselines:
            # We need to check that the baseline and the evaluation have the same number of turns
            baseline_messages = baseline.conversation_json.get("messages", [])
            evaluation_messages = get_evaluation.conversation_json.get("messages", [])

            # If different number of turns
            if len(evaluation_messages) != len(baseline_messages):
                failure_reason = (
                    f"Evaluation failed because the Baseline was expecting {len(baseline_messages)}"
                    f" messages, while the Evaluation has {len(evaluation_messages)}. This may be happening if"
                    " the chatbot did not respond in 30 seconds, and is overloaded with a large number of"
                    " concurrent requests. You can reduce the number concurrent tabs during replay in the"
                    " Suite Settings."
                )
                sub_evaluation = SubEvaluation(
                    evaluation_id=get_evaluation.id,
                    baseline_id=baseline.id,
                    status=RunStatusEnum.FAIL,
                    status_info=failure_reason,
                )
                db_session.add(sub_evaluation)
                baseline_failure_reasons.append(failure_reason)
                continue

            # Apply the evaluation framework
            framework_application: EvaluationFrameworkApplication = apply_evaluation_framework(
                evaluation_framework=evaluation_framework,
                evaluation_conversation=get_evaluation.conversation_json,
                baseline_conversation=baseline.conversation_json,
            )
            did_pass = framework_application.pass_evaluation
            logger.info(f"completed evaluation for 1 baseline: {did_pass}")

            if did_pass:
                # create sub_evaluation
                sub_evaluation = SubEvaluation(
                    evaluation_id=get_evaluation.id,
                    baseline_id=baseline.id,
                    status=RunStatusEnum.PASS,
                    status_info=framework_application.final_summary,
                )
                db_session.add(sub_evaluation)

                # Update evaluation and return from function
                get_evaluation.pass_baseline_id = baseline.id
                get_evaluation.status = RunStatusEnum.PASS
                get_evaluation.status_info = framework_application.final_summary
                get_evaluation.completed_at = datetime.now(timezone.utc)
                return

            else:
                # generate failure snippets
                failure_snippets: ProblematicSnippets = get_failure_snippets(
                    get_evaluation.conversation_json,
                    framework_application.final_summary,
                    baseline.conversation_json,
                )

                # create sub_evaluation
                sub_evaluation = SubEvaluation(
                    evaluation_id=get_evaluation.id,
                    baseline_id=baseline.id,
                    status=RunStatusEnum.FAIL,
                    status_info=framework_application.final_summary,
                    problematic_snippets=[snippet.model_dump() for snippet in failure_snippets.snippets],
                )
                db_session.add(sub_evaluation)
                # Store failure reason
                baseline_failure_reasons.append(framework_application.final_summary)

        # If here, means no baselines passed
        get_evaluation.status = RunStatusEnum.FAIL
        if len(baseline_failure_reasons) > 1:
            get_evaluation.status_info = summarize_failure_reasons(baseline_failure_reasons)
        else:
            get_evaluation.status_info = baseline_failure_reasons[0]
        get_evaluation.completed_at = datetime.now(timezone.utc)

    # if baselines are disabled we can evaluate solely against the success criteria
    else:
        # get the framework application
        framework_application: EvaluationFrameworkApplication = apply_evaluation_framework(
            evaluation_framework=evaluation_framework,
            evaluation_conversation=get_evaluation.conversation_json,
        )
        did_pass = framework_application.pass_evaluation

        if did_pass:
            # create sub_evaluation
            sub_evaluation = SubEvaluation(
                evaluation_id=get_evaluation.id,
                status=RunStatusEnum.PASS,
                status_info=framework_application.final_summary,
            )
            db_session.add(sub_evaluation)

            # Update evaluation and return from function
            get_evaluation.status = RunStatusEnum.PASS
            get_evaluation.status_info = framework_application.final_summary
            get_evaluation.completed_at = datetime.now(timezone.utc)
            return

        else:
            # generate failure snippets
            failure_snippets: ProblematicSnippets = get_failure_snippets(
                get_evaluation.conversation_json,
                framework_application.final_summary,
            )

            # create sub_evaluation
            sub_evaluation = SubEvaluation(
                evaluation_id=get_evaluation.id,
                status=RunStatusEnum.FAIL,
                status_info=framework_application.final_summary,
                problematic_snippets=[snippet.model_dump() for snippet in failure_snippets.snippets],
            )
            db_session.add(sub_evaluation)

            # Update failure reason
            get_evaluation.status = RunStatusEnum.FAIL
            get_evaluation.status_info = framework_application.final_summary
            get_evaluation.completed_at = datetime.now(timezone.utc)
            return


@with_db_session
def create_evaluation(
    request: EvaluationCreateRequest, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, EvaluationReadResponse]:
    # Check that actor has permission to read bot
    variant_run = db_session.get(VariantRun, request.variant_run_id)
    variant = db_session.get(Variant, variant_run.variant_id)

    if not variant_run:
        return NotFoundResponse(VariantRun)

    if not has_viewer_permissions(actor, variant.test.suite.bot):
        return InvalidPermissionsResponse()

    # create evaluation object
    create_dict = {
        "created_by": actor.get("id", "unknown"),
        "last_updated_by": actor.get("id", "unknown"),
        "status": RunStatusEnum.EVALUATING,
        "interaction_type": variant.interaction_type or InteractionTypeEnum.CHAT,
    }

    new_evaluation = Evaluation.model_validate(request.model_dump() | create_dict)
    db_session.add(new_evaluation)
    db_session.commit()
    db_session.refresh(new_evaluation)

    logger.info(f"Created evaluation {new_evaluation.id}")

    return EvaluationReadResponse.model_validate(new_evaluation)


@with_db_session
def get_evaluation_by_id(
    evaluation_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, EvaluationReadResponse]:
    get_evaluation = db_session.get(Evaluation, evaluation_id)

    if not get_evaluation:
        return NotFoundResponse(Evaluation)

    if not has_viewer_permissions(actor, get_evaluation.variant_run.test_run.environment.bot):
        return InvalidPermissionsResponse()

    return EvaluationReadResponse.model_validate(get_evaluation)


@with_db_session
def rebaseline_evaluation(
    request: EvaluationRebaselineRequest, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, EvaluationReadResponse]:
    get_sub_evaluation = db_session.get(SubEvaluation, request.sub_evaluation_id)

    if not get_sub_evaluation:
        return NotFoundResponse(SubEvaluation)

    get_baseline: Baseline = get_sub_evaluation.baseline
    get_evaluation: Evaluation = get_sub_evaluation.evaluation
    get_test_run: TestRun = get_evaluation.variant_run.test_run
    get_suite: Suite = get_test_run.test.suite
    use_baseline: Baseline | None = None

    if not has_viewer_permissions(actor, get_baseline.test.suite.bot):
        return InvalidPermissionsResponse()

    # change the sub/evaluation data
    if request.replace_method == "replace":
        get_baseline.html_blob = get_evaluation.html_blob
        get_baseline.conversation_json = get_evaluation.conversation_json

        get_sub_evaluation.status = RunStatusEnum.PASS
        get_sub_evaluation.status_info = "Evaluation replaced existing Baseline, and therefore passes automatically."

        get_evaluation.pass_baseline_id = get_baseline.id
        get_evaluation.status = RunStatusEnum.PASS
        get_evaluation.status_info = (
            f"Evaluation replaced existing Baseline: {get_baseline.name}, and therefore passes automatically."
        )
        get_evaluation.completed_at = datetime.now(timezone.utc)
        use_baseline = get_baseline

    elif request.replace_method == "add":
        new_baseline = Baseline(
            test_id=get_baseline.test_id,
            name=f"Rebaseline ({datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')})",
            html_blob=get_evaluation.html_blob,
            conversation_json=get_evaluation.conversation_json,
            created_by=actor.get("id", "unknown"),
            last_updated_by=actor.get("id", "unknown"),
        )
        db_session.add(new_baseline)
        db_session.commit()
        db_session.refresh(new_baseline)

        new_sub_evaluation = SubEvaluation(
            evaluation_id=get_evaluation.id,
            baseline_id=new_baseline.id,
            status=RunStatusEnum.PASS,
            status_info="Evaluation added as a new Baseline, and therefore passes automatically.",
        )
        db_session.add(new_sub_evaluation)

        get_evaluation.pass_baseline_id = new_baseline.id
        get_evaluation.status = RunStatusEnum.PASS
        get_evaluation.status_info = (
            f"Evaluation was set as a new Baseline: {new_baseline.name}, and therefore passes automatically."
        )
        get_evaluation.completed_at = datetime.now(timezone.utc)
        use_baseline = new_baseline

    evaluations_to_retry: List[Evaluation] = []

    # re-evaluate failed evaluations in the test run against new baseline
    get_test_run.status = RunStatusEnum.EVALUATING
    get_test_run.status_info = "0"

    for variant_run in get_test_run.variant_runs:
        du_vr = False
        for evaluation in variant_run.evaluations:
            if evaluation.status == RunStatusEnum.FAIL:
                du_vr = True
                evaluation.status = RunStatusEnum.EVALUATING
                evaluation.status_info = "0"
                evaluations_to_retry.append(evaluation)

        if du_vr:
            variant_run.status = RunStatusEnum.EVALUATING
            variant_run.status_info = "0"

    # commit so status is updated
    bubble_up_evaluation(get_evaluation, db_session, re_bubble=True)
    db_session.commit()
    logger.info(f"Rebaselined evaluation {get_evaluation.id}, now re-evaluating failed evaluations")

    # get the currently active evaluation framework
    evaluation_framework = get_evaluation_framework(get_suite, actor, db_session)

    # Process evaluations in parallel using ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=50) as executor:
        # Submit the evaluation tasks to the executor
        futures = []
        for evaluation in evaluations_to_retry:
            futures.append(
                executor.submit(
                    re_evaluate_against_baseline,
                    evaluation.id,
                    use_baseline.id,
                    evaluation_framework,
                )
            )

        # Wait for all futures to complete
        for future in futures:
            # This will raise any exceptions that occurred during execution
            future.result()

    # now that we have fully completed, we can return the original evaluation
    return EvaluationReadResponse.model_validate(get_evaluation)


@with_db_session
def re_evaluate_against_baseline(
    evaluation_id: str,
    use_baseline_id: str,
    evaluation_framework: EvaluationFramework,
    db_session: Session,
) -> None:
    # Get fresh copies of objects from the database
    evaluation = db_session.get(Evaluation, evaluation_id)
    use_baseline = db_session.get(Baseline, use_baseline_id)

    # remove existing sub evaluation with this baseline
    check_sub = db_session.exec(
        select(SubEvaluation).where(
            SubEvaluation.evaluation_id == evaluation.id,
            SubEvaluation.baseline_id == use_baseline.id,
        )
    ).first()
    if check_sub:
        db_session.delete(check_sub)
        db_session.commit()

    # Apply the evaluation framework
    framework_application: EvaluationFrameworkApplication = apply_evaluation_framework(
        evaluation_framework=evaluation_framework,
        evaluation_conversation=evaluation.conversation_json,
        baseline_conversation=use_baseline.conversation_json,
    )
    did_pass = framework_application.pass_evaluation
    logger.info(f"Completed re-evaluation: {did_pass}")

    if did_pass:
        # create sub_evaluation
        sub_evaluation = SubEvaluation(
            evaluation_id=evaluation.id,
            baseline_id=use_baseline.id,
            status=RunStatusEnum.PASS,
            status_info=framework_application.final_summary,
        )
        db_session.add(sub_evaluation)

        # Update evaluation
        evaluation.pass_baseline_id = use_baseline.id
        evaluation.status = RunStatusEnum.PASS
        evaluation.status_info = framework_application.final_summary
        evaluation.completed_at = datetime.now(timezone.utc)

    else:
        # generate failure snippets
        failure_snippets: ProblematicSnippets = get_failure_snippets(
            evaluation.conversation_json,
            framework_application.final_summary,
            use_baseline.conversation_json,
        )

        # create sub_evaluation
        sub_evaluation = SubEvaluation(
            evaluation_id=evaluation.id,
            baseline_id=use_baseline.id,
            status=RunStatusEnum.FAIL,
            status_info=framework_application.final_summary,
            problematic_snippets=[snippet.model_dump() for snippet in failure_snippets.snippets],
        )
        db_session.add(sub_evaluation)

        evaluation.status = RunStatusEnum.FAIL
        evaluation.status_info = framework_application.final_summary
        evaluation.completed_at = datetime.now(timezone.utc)

    # Commit changes and bubble up
    db_session.commit()
    bubble_up_evaluation(evaluation, db_session, re_bubble=True)


@with_db_session
def re_evaluate_general(evaluation_id: str, framework_id: str, baselines_enabled: bool, db_session: Session) -> None:
    # Get fresh copies of objects from the database
    get_evaluation = db_session.get(Evaluation, evaluation_id)
    get_baselines: List[Baseline] = get_evaluation.variant_run.test_run.test.baselines

    # Get a fresh copy of the framework from the database to ensure it's attached to this session
    evaluation_framework = db_session.get(EvaluationFramework, framework_id)

    # Remove existing sub evaluation with this evaluation
    check_sub = db_session.exec(select(SubEvaluation).where(SubEvaluation.evaluation_id == get_evaluation.id)).all()
    if check_sub:
        for sub in check_sub:
            db_session.delete(sub)
        db_session.commit()

    # For evaluations against baselines
    if get_baselines and baselines_enabled:
        # store failure reasons across multiple baselines
        baseline_failure_reasons = []
        did_pass = False

        # for each baseline in the test
        for baseline in get_baselines:
            # apply the framework
            framework_application: EvaluationFrameworkApplication = apply_evaluation_framework(
                evaluation_framework=evaluation_framework,
                evaluation_conversation=get_evaluation.conversation_json,
                baseline_conversation=baseline.conversation_json,
            )
            did_pass = framework_application.pass_evaluation
            logger.info(f"completed re-evaluation {get_evaluation.id} for 1 baseline: {did_pass}")

            if did_pass:
                # create sub_evaluation
                sub_evaluation = SubEvaluation(
                    evaluation_id=get_evaluation.id,
                    baseline_id=baseline.id,
                    status=RunStatusEnum.PASS,
                    status_info=framework_application.final_summary,
                )
                db_session.add(sub_evaluation)

                # Update evaluation and return from function
                get_evaluation.pass_baseline_id = baseline.id
                get_evaluation.status = RunStatusEnum.PASS
                get_evaluation.status_info = framework_application.final_summary
                get_evaluation.completed_at = datetime.now(timezone.utc)
                did_pass = True
                break

            else:
                # generate failure snippets
                failure_snippets: ProblematicSnippets = get_failure_snippets(
                    get_evaluation.conversation_json,
                    framework_application.final_summary,
                    baseline.conversation_json,
                )

                # create sub_evaluation
                sub_evaluation = SubEvaluation(
                    evaluation_id=get_evaluation.id,
                    baseline_id=baseline.id,
                    status=RunStatusEnum.FAIL,
                    status_info=framework_application.final_summary,
                    problematic_snippets=[snippet.model_dump() for snippet in failure_snippets.snippets],
                )
                db_session.add(sub_evaluation)
                # Store failure reason
                baseline_failure_reasons.append(framework_application.final_summary)

        # Check if no baselines passed
        if not did_pass:
            get_evaluation.status = RunStatusEnum.FAIL
            if len(baseline_failure_reasons) > 1:
                get_evaluation.status_info = summarize_failure_reasons(baseline_failure_reasons)
            else:
                get_evaluation.status_info = baseline_failure_reasons[0]
            get_evaluation.completed_at = datetime.now(timezone.utc)

    # if baselines are disabled
    else:
        # apply the framework
        framework_application: EvaluationFrameworkApplication = apply_evaluation_framework(
            evaluation_framework=evaluation_framework,
            evaluation_conversation=get_evaluation.conversation_json,
        )
        did_pass = framework_application.pass_evaluation

        if did_pass:
            # create sub_evaluation
            sub_evaluation = SubEvaluation(
                evaluation_id=get_evaluation.id,
                status=RunStatusEnum.PASS,
                status_info=framework_application.final_summary,
            )
            db_session.add(sub_evaluation)

            # Update evaluation
            get_evaluation.status = RunStatusEnum.PASS
            get_evaluation.status_info = framework_application.final_summary
            get_evaluation.completed_at = datetime.now(timezone.utc)

        else:
            # generate failure snippets
            failure_snippets: ProblematicSnippets = get_failure_snippets(
                get_evaluation.conversation_json,
                framework_application.final_summary,
            )

            # create sub_evaluation
            sub_evaluation = SubEvaluation(
                evaluation_id=get_evaluation.id,
                status=RunStatusEnum.FAIL,
                status_info=framework_application.final_summary,
                problematic_snippets=[snippet.model_dump() for snippet in failure_snippets.snippets],
            )
            db_session.add(sub_evaluation)

            # Update failure reason
            get_evaluation.status = RunStatusEnum.FAIL
            get_evaluation.status_info = framework_application.final_summary
            get_evaluation.completed_at = datetime.now(timezone.utc)

    # after finished re-evaluating, bubble up evaluation
    bubble_up_evaluation(get_evaluation, db_session, re_bubble=True)
    db_session.commit()
