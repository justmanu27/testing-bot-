from concurrent.futures import ThreadPoolExecutor
from typing import List, Union

from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.evaluations import re_evaluate_general
from src.core.utils import (
    generate_evaluation_framework,
    get_evaluation_framework,
    has_viewer_permissions,
    set_feedback_framework_snippet,
)
from src.db import with_db_session
from src.models.api_schema import (
    EvaluationFrameworkReadResponse,
    FrameworkFeedbackCreateRequest,
    FrameworkFeedbackReadResponse,
    FrameworkFeedbackUpdateRequest,
    InvalidPermissionsResponse,
    ListEvaluationFrameworkReadResponse,
    ListFrameworkFeedbackReadResponse,
    NotFoundResponse,
    SuccessResponse,
)
from src.models.db_schema import (
    Evaluation,
    EvaluationFramework,
    FrameworkFeedback,
    Suite,
    SuiteRun,
    TestRun,
    VariantRun,
)
from src.models.enums import ReEvaluateOptionEnum, RunStatusEnum, SuiteStatusEnum
from src.models.llm_evals import EvaluationFrameworkSteps
from src.settings import logger


@with_db_session
def get_framework_feedback_by_suite_id(
    suite_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListFrameworkFeedbackReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # if the user does not have read permissions on the suite, return
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get all feedback for the suite
    get_feedback = db_session.exec(
        select(FrameworkFeedback)
        .where(FrameworkFeedback.suite_id == get_suite.id)
        .order_by(FrameworkFeedback.created_at.asc())
    ).all()

    return ListFrameworkFeedbackReadResponse(
        data=[FrameworkFeedbackReadResponse.model_validate(feedback) for feedback in get_feedback]
    )


@with_db_session
def get_framework_history_by_suite_id(
    suite_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListEvaluationFrameworkReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # if the user does not have read permissions on the suite, return
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    get_framework_history = db_session.exec(
        select(EvaluationFramework)
        .where(EvaluationFramework.suite_id == get_suite.id)
        .order_by(EvaluationFramework.created_at.desc())
    ).all()

    return ListEvaluationFrameworkReadResponse(
        data=[EvaluationFrameworkReadResponse.model_validate(framework) for framework in get_framework_history]
    )


@with_db_session
def update_framework_feedback(
    request: FrameworkFeedbackUpdateRequest, suite_id: str, feedback_id: str, actor: dict, db_session: Session
):
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # if the user does not have read permissions on the suite, return
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    get_feedback = db_session.get(FrameworkFeedback, feedback_id)

    if not get_feedback:
        return NotFoundResponse(FrameworkFeedback)

    get_feedback.user_comment = request.user_comment
    db_session.commit()
    db_session.refresh(get_feedback)

    return FrameworkFeedbackReadResponse.model_validate(get_feedback)


@with_db_session
def delete_framework_feedback(
    suite_id: str, feedback_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # if the user does not have read permissions on the suite, return
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    get_feedback = db_session.get(FrameworkFeedback, feedback_id)

    if not get_feedback:
        return NotFoundResponse(FrameworkFeedback)

    db_session.delete(get_feedback)
    db_session.commit()

    return SuccessResponse(message="Framework feedback deleted successfully")


def set_status_for_re_evaluation(test_run: TestRun, status_match: RunStatusEnum) -> List[Evaluation]:
    """
    This function will go through all Evaluations in the TestRun and if they match the status_match,
    it will set the status to EVALUATING (status_info to "0") and append the Evaluation to the
    returned list. This function will also update the parent object statuses and status_info.
    """
    re_evaluations: List[Evaluation] = []

    vr_completed = []
    num_matched_vr = 0

    for variant_run in test_run.variant_runs:
        num_matched_ev = 0
        num_total_ev = len(variant_run.evaluations)
        for evaluation in variant_run.evaluations:
            if evaluation.status == status_match:
                num_matched_ev += 1
                re_evaluations.append(evaluation)
                evaluation.status = RunStatusEnum.EVALUATING
                evaluation.status_info = "0"

        # if updated any evaluations, update variant run status
        if num_matched_ev > 0:
            variant_run.status = RunStatusEnum.EVALUATING
            percent_complete = (num_total_ev - num_matched_ev) / num_total_ev
            variant_run.status_info = f"{percent_complete:.2f}"
            vr_completed.append(percent_complete)
            num_matched_vr += 1
        else:
            vr_completed.append(1)

    # if updated any variant runs, update the test run
    if num_matched_vr > 0:
        test_run.status = RunStatusEnum.EVALUATING
        percent_complete = sum(vr_completed) / len(vr_completed)
        test_run.status_info = f"{percent_complete:.2f}"

    return re_evaluations


@with_db_session
def create_framework_feedback(
    request: FrameworkFeedbackCreateRequest, suite_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, FrameworkFeedbackReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # if the user does not have read permissions on the suite, return
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    logger.info(f"Creating feedback with comment: {request.user_comment}")

    # create the feedback
    new_feedback = FrameworkFeedback(
        suite_id=get_suite.id,
        user_comment=request.user_comment,
        created_by=actor.get("id", "unknown"),
        last_updated_by=actor.get("id", "unknown"),
    )

    # if the feedback is associated with an evaluation, set the evaluation status
    if request.evaluation_id:
        get_evaluation = db_session.get(Evaluation, request.evaluation_id)

        if not get_evaluation:
            return NotFoundResponse(Evaluation)

        new_feedback.evaluation_status = get_evaluation.status
        new_feedback.evaluation_status_info = get_evaluation.status_info
        new_feedback.evaluation_id = get_evaluation.id
        new_feedback.variant_run_id = get_evaluation.variant_run_id
        new_feedback.test_run_id = get_evaluation.variant_run.test_run_id

    db_session.add(new_feedback)
    db_session.commit()
    db_session.refresh(new_feedback)

    # if no option was sent, just return the new feedback
    if not request.re_evaluate_option:
        return FrameworkFeedbackReadResponse.model_validate(new_feedback)

    re_evaluations: List[Evaluation] = []

    variant_run: VariantRun = get_evaluation.variant_run
    test_run: TestRun = variant_run.test_run

    original_status = get_evaluation.status

    # for single evaluation only
    if request.re_evaluate_option == ReEvaluateOptionEnum.SINGLE:
        get_evaluation.status = RunStatusEnum.EVALUATING
        get_evaluation.status_info = "0"
        re_evaluations.append(get_evaluation)

    # for test run only
    if request.re_evaluate_option == ReEvaluateOptionEnum.TEST_RUN:
        re_evaluations.extend(set_status_for_re_evaluation(test_run, original_status))

    # for suite run only
    if request.re_evaluate_option == ReEvaluateOptionEnum.SUITE_RUN:
        suite_run: SuiteRun = test_run.suite_run

        tr_completed = []
        for test_run in suite_run.test_runs:
            result = set_status_for_re_evaluation(test_run, original_status)
            if result:
                re_evaluations.extend(result)
                tr_completed.append(float(test_run.status_info))
            else:
                tr_completed.append(1)

        suite_run.status = RunStatusEnum.EVALUATING
        percent_complete = sum(tr_completed) / len(tr_completed)
        suite_run.status_info = f"{percent_complete:.2f}"

    # commit changes to the status
    db_session.commit()

    # get the existing framework
    get_framework = get_evaluation_framework(get_suite, actor, db_session)

    # get all feedback for the suite
    get_feedback = db_session.exec(
        select(FrameworkFeedback)
        .where(FrameworkFeedback.suite_id == get_suite.id)
        .order_by(FrameworkFeedback.created_at.desc())
    ).all()

    # get the success criteria
    get_success_criteria = get_suite.default_success_criteria

    # TODO: get the policy context
    policy_context = None

    get_suite.status = SuiteStatusEnum.GENERATING_FRAMEWORK
    db_session.commit()

    # regenerate the new framework
    response: EvaluationFrameworkSteps = generate_evaluation_framework(
        get_success_criteria, policy_context, get_framework, get_feedback
    )

    # create new framework and set it as active (set the existing one to inactive)
    get_framework.active = False
    new_framework = EvaluationFramework(
        suite_id=get_suite.id,
        active=True,
        content=response.description,
        steps=[step.model_dump() for step in response.steps],
        created_by=actor.get("id", "unknown"),
        last_updated_by=actor.get("id", "unknown"),
    )
    db_session.add(new_framework)
    db_session.commit()
    db_session.refresh(new_framework)

    # set the framework snippets for each feedback
    logger.info(f"Setting framework snippets for {len(get_feedback)} feedbacks")
    with ThreadPoolExecutor(max_workers=50) as executor:
        futures = []
        for feedback in get_feedback:
            futures.append(
                executor.submit(
                    set_feedback_framework_snippet,
                    feedback.id,
                    new_framework.id,
                )
            )

        # Wait for all futures to complete
        for future in futures:
            # This will raise any exceptions that occurred during execution
            future.result()

    get_suite.status = SuiteStatusEnum.READY
    db_session.commit()

    # Now that we have regenerated the framework, we can re-evaluate the evaluations
    with ThreadPoolExecutor(max_workers=50) as executor:
        futures = []
        for evaluation in re_evaluations:
            futures.append(
                executor.submit(
                    re_evaluate_general,
                    evaluation.id,
                    new_framework.id,
                    get_suite.default_baselines_enabled,
                )
            )

        # Wait for all futures to complete
        for future in futures:
            # This will raise any exceptions that occurred during execution
            future.result()

    return FrameworkFeedbackReadResponse.model_validate(new_feedback)


@with_db_session
def regenerate_evaluation_framework(
    suite_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, EvaluationFrameworkReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # if the user does not have read permissions on the suite, return
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get the framework
    get_framework = get_evaluation_framework(get_suite, actor, db_session)

    # get all feedback for the suite
    get_feedback = db_session.exec(
        select(FrameworkFeedback)
        .where(FrameworkFeedback.suite_id == get_suite.id)
        .order_by(FrameworkFeedback.created_at.desc())
    ).all()

    # get the success criteria
    get_success_criteria = get_suite.default_success_criteria

    # TODO: get the policy context
    policy_context = None

    get_suite.status = SuiteStatusEnum.GENERATING_FRAMEWORK
    db_session.commit()

    # regenerate the new framework
    response: EvaluationFrameworkSteps = generate_evaluation_framework(
        get_success_criteria, policy_context, get_framework, get_feedback
    )

    # create new framework and set it as active (set the existing one to inactive)
    get_framework.active = False
    new_framework = EvaluationFramework(
        suite_id=get_suite.id,
        active=True,
        content=response.description,
        steps=[step.model_dump() for step in response.steps],
        created_by=actor.get("id", "unknown"),
        last_updated_by=actor.get("id", "unknown"),
    )

    db_session.add(new_framework)
    db_session.commit()
    db_session.refresh(new_framework)

    # set the framework snippets for each feedback
    logger.info(f"Setting framework snippets for {len(get_feedback)} feedbacks")
    with ThreadPoolExecutor(max_workers=50) as executor:
        futures = []
        for feedback in get_feedback:
            futures.append(
                executor.submit(
                    set_feedback_framework_snippet,
                    feedback.id,
                    new_framework.id,
                )
            )

        # Wait for all futures to complete
        for future in futures:
            # This will raise any exceptions that occurred during execution
            future.result()

    get_suite.status = SuiteStatusEnum.READY
    db_session.commit()

    return EvaluationFrameworkReadResponse.model_validate(new_framework)


@with_db_session
def get_evaluation_framework_by_suite_id(
    suite_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, EvaluationFrameworkReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # if user does not have read permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    framework = get_evaluation_framework(get_suite, actor, db_session)

    return EvaluationFrameworkReadResponse.model_validate(framework)
