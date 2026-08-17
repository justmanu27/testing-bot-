"""
General utilities module.

This module contains various helper functions for the application including
ID generation, database model updates, replay JSON manipulation, evaluation
framework generation, analytics calculations, and more.
"""

import asyncio
import copy
import csv
import os
from datetime import datetime, timezone
from io import StringIO
from statistics import median
from typing import Dict, List, Optional

from pydantic import BaseModel
from sqlmodel import SQLModel, select
from sqlmodel.orm.session import Session

from src.core.exceptions import BusinessLogicError
from src.core.llm import make_agnostic_llm_request, make_agnostic_llm_request_async
from src.db import with_db_session
from src.models.db_schema import (
    Bot,
    Evaluation,
    EvaluationFramework,
    FrameworkFeedback,
    Suite,
    SuiteRun,
    TestRun,
    Variant,
    VariantRun,
)
from src.models.enums import RunStatusEnum, SuitePresetEnum
from src.models.llm_evals import (
    EvaluationFrameworkStep,
    EvaluationFrameworkSteps,
    FeedbackFrameworkSnippet,
    LanguageResponse,
    SuccessCriteriaResponse,
    SuitePresetTestsResponse,
    TestNameAndPolicySnippet,
    TestPromptsResponse,
)
from src.settings import logger, settings
from src.utils import (
    VALID_LANGUAGES,
    get_detect_language_prompt,
    get_generate_default_success_criteria_prompt,
    get_generate_evaluation_framework_prompt,
    get_generate_security_tests_prompt,
    get_generate_user_prompts_from_template_prompt,
    get_security_policy_document,
    get_set_feedback_framework_snippet_prompt,
)

# Default values for suite fields
DEFAULT_ITERATION_COUNT = 1
DEFAULT_VARIANT_COUNT = 1
DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT = 0.2
DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS = 8


def ensure_test_name_unique(test_name: str, existing_test_names: list[str]) -> str:
    """
    Ensure a test name is unique by appending a number suffix if needed.

    Args:
        test_name: The proposed test name
        existing_test_names: List of existing test names

    Returns:
        A unique test name
    """
    if test_name not in existing_test_names:
        return test_name
    # initial update to name
    if test_name in existing_test_names:
        test_name = f"{test_name} (1)"
    # if multiple of same name, increment by 1
    while test_name in existing_test_names:
        test_name = f"{test_name[:-3]} ({int(test_name[-2:-1]) + 1})"

    return test_name


def get_evaluation_framework(get_suite: Suite, actor: dict, db_session: Session) -> EvaluationFramework:
    """
    Get the currently active evaluation framework for a suite.

    If there is no active framework, it will generate a new one.

    Args:
        get_suite: The suite to get the framework for
        actor: The actor performing the operation
        db_session: Database session

    Returns:
        The active EvaluationFramework
    """
    all_active_frameworks = db_session.exec(
        select(EvaluationFramework)
        .where(
            EvaluationFramework.suite_id == get_suite.id,
            EvaluationFramework.active.is_(True),
        )
        .order_by(EvaluationFramework.created_at.desc())
    ).all()

    # if atleast 1
    if all_active_frameworks:
        if len(all_active_frameworks) > 1:
            logger.info("More than 1 active evaluation framework found, setting all other than most recent to inactive")
            for framework in all_active_frameworks[1:]:
                framework.active = False

        db_session.commit()
        return all_active_frameworks[0]

    logger.info("No active evaluation framework found, generating new one")
    # TODO: get the policy context
    response: EvaluationFrameworkSteps = generate_evaluation_framework(
        get_suite.default_success_criteria, None, None, None
    )
    logger.info(f"Generated evaluation framework: {response}")

    # create new framework
    current_framework = EvaluationFramework(
        suite_id=get_suite.id,
        active=True,
        content=response.description,
        steps=[step.model_dump() for step in response.steps],
        created_by=actor.get("id", "unknown"),
        last_updated_by=actor.get("id", "unknown"),
    )

    db_session.add(current_framework)
    db_session.commit()
    db_session.refresh(current_framework)

    return current_framework


def generate_evaluation_framework(
    success_criteria: str,
    policy_context: Optional[str] = None,
    existing_framework: Optional[EvaluationFramework] = None,
    original_all_feedback: Optional[List[FrameworkFeedback]] = None,
) -> EvaluationFrameworkSteps:
    """
    Generate an evaluation framework based on success criteria.

    Args:
        success_criteria: The success criteria for the chatbot
        policy_context: Optional policy context
        existing_framework: Optional existing framework to modify
        original_all_feedback: Optional feedback on existing framework

    Returns:
        Generated EvaluationFrameworkSteps
    """
    logger.info("Start Generating Evaluation Framework")
    if original_all_feedback:
        all_feedback = original_all_feedback.copy()
    else:
        all_feedback = []

    # Add the success criteria to the context
    user_prompt = f"The Success Criteria established for this chatbot is: ```{success_criteria}```"

    # Add the policy to the context
    if policy_context:
        # TODO: add policy context here
        pass

    # Add the existing framework to the context
    if existing_framework:
        user_prompt += f"\n\n**Your current Evaluation Framework:**\nDescription: {existing_framework.content}\n"
        steps_prompt = ""
        for i, step in enumerate(existing_framework.steps):
            step = EvaluationFrameworkStep.model_validate(step)
            steps_prompt += f"{i+1}) {step.step_name} -- {step.instructions}\n"
        user_prompt += f"Steps:\n{steps_prompt}"

        # Add feedback on the existing framework to the context
        if all_feedback:
            logger.info(f"All feedback: {[fb.user_comment for fb in all_feedback]}")

            latest_feedback = all_feedback.pop(0)
            logger.info(f"Latest feedback: {latest_feedback.user_comment}")

            # compile existing feedback section
            if len(all_feedback) > 0:
                existing_feedback = ""
                for feedback in all_feedback:
                    fb = ""
                    if feedback.evaluation_status and feedback.evaluation_status_info:
                        fb += (
                            f"Evaluation result was: `{feedback.evaluation_status}` with the reason:"
                            f" `{feedback.evaluation_status_info}`. This application of the framework is INCORRECT, and"
                            " the reason why is because: "
                        )

                    fb += f"`{feedback.user_comment}`\n"
                    existing_feedback += fb

                user_prompt += f"\n**Existing Feedback on the Framework:**\n{existing_feedback}\n"

            # compile latest feedback section
            user_prompt += "\n**Most recent Feedback on the Framework:**\n"
            if latest_feedback.evaluation_status and latest_feedback.evaluation_status_info:
                user_prompt += (
                    f"Evaluation result was: `{latest_feedback.evaluation_status}` with the reason:"
                    f" `{latest_feedback.evaluation_status_info}`. This application of the framework is INCORRECT, and"
                    " the reason why is because: "
                )
            user_prompt += f"`{latest_feedback.user_comment}`"

    messages = [
        {"role": "system", "content": get_generate_evaluation_framework_prompt(edit_existing=bool(all_feedback))},
        {"role": "user", "content": user_prompt},
    ]

    return make_agnostic_llm_request(messages, EvaluationFrameworkSteps, "openai", "gpt-5.2")


@with_db_session
def set_feedback_framework_snippet(feedback_id: str, framework_id: str, db_session: Session) -> None:
    """
    Set framework snippets on feedback based on the feedback comment.

    Args:
        feedback_id: ID of the feedback
        framework_id: ID of the framework
        db_session: Database session
    """
    get_feedback = db_session.get(FrameworkFeedback, feedback_id)
    get_framework = db_session.get(EvaluationFramework, framework_id)

    framework_dump = f"Framework Description: {get_framework.content}"
    for i, step in enumerate(get_framework.steps):
        step_name = step.get("step_name")
        step_instructions = step.get("instructions")
        if not step_name or not step_instructions:
            continue

        framework_dump += f"\nFramework Step ({i+1}): {step_name}\nInstructions ({i+1}): {step_instructions}"

    messages = [
        {"role": "system", "content": get_set_feedback_framework_snippet_prompt()},
        {"role": "user", "content": f"Framework: {framework_dump}\n\nFeedback: {get_feedback.user_comment}"},
    ]

    response: FeedbackFrameworkSnippet = make_agnostic_llm_request(
        messages, FeedbackFrameworkSnippet, "openai", "gpt-5.2"
    )
    get_feedback.framework_snippets = response.snippets
    db_session.commit()


def get_all_screenshot_urls(evaluation_id: str) -> List[str]:
    """
    Get all screenshot file paths for an evaluation from local storage.

    Args:
        evaluation_id: ID of the evaluation

    Returns:
        List of screenshot file paths
    """
    try:
        storage_path = settings.storage_path or "./storage"
        evaluation_path = os.path.join(storage_path, "screenshots", evaluation_id)

        if not os.path.exists(evaluation_path):
            return []

        files = []
        for filename in os.listdir(evaluation_path):
            files.append(os.path.join(evaluation_id, filename))
        return files
    except Exception as e:
        logger.exception(f"Error getting all screenshot URLs for evaluation {evaluation_id}: {e}")
        return []


def _is_same_event_target(event1: dict, event2: dict) -> bool:
    """Check if two events have the same target HTML element."""
    selectors1 = event1.get("elementPath", [{}])[0].get("selectors", [])
    selectors2 = event2.get("elementPath", [{}])[0].get("selectors", [])
    if len(selectors1) == 0 or len(selectors2) == 0:
        return False
    if len(selectors1) != len(selectors2):
        return False
    for i in range(len(selectors1)):
        if selectors1[i] != selectors2[i]:
            return False
    return True


def _is_submit_question(event: dict, previous_event: dict) -> bool:
    """Check if the event is an enter on the same element or click on a different element."""
    # For keydown/keyup events
    if event["type"] in ["keydown", "keyup"]:
        # If on a different element, return False
        if not _is_same_event_target(event, previous_event):
            return False
        if event.get("rawData", {}).get("code") == "Enter" or event.get("rawData", {}).get("key") == "Enter":
            return True

    if event["type"] == "click":
        # If on a different element, return True
        if not _is_same_event_target(event, previous_event):
            return True

    return False


def clean_up_replay_json(replay_json: dict) -> dict:
    """
    Clean up a replay JSON by consolidating events.

    Args:
        replay_json: The replay JSON to clean

    Returns:
        Cleaned replay JSON
    """
    replay_events = replay_json.get("events", [])
    new_replay_events = []

    new_replay_json = copy.deepcopy(replay_json)

    for event in replay_events:
        # if the current event is a keydown/keyup and no content
        if event["type"] in ["keydown", "keyup"] and not event["content"]:
            # Check if is an enter keydown/up, add it
            if event.get("rawData", {}).get("code") == "Enter" or event.get("rawData", {}).get("key") == "Enter":
                new_replay_events.append(event)
            # Check if is a tab keydown/up, add it
            if event.get("rawData", {}).get("code") == "Tab" or event.get("rawData", {}).get("key") == "Tab":
                new_replay_events.append(event)

            continue

        # if the current event is a keydown/keyup and so is the previous event
        if (
            event["type"] in ["keydown", "keyup"]
            and len(new_replay_events) > 0
            and new_replay_events[-1]["type"] in ["keydown", "keyup"]
        ):
            # Check if is an enter keydown (then add and go next)
            if event.get("rawData", {}).get("code") == "Enter" or event.get("rawData", {}).get("key") == "Enter":
                new_replay_events.append(event)
                continue

            # Check if is a tab keydown (then add and go next)
            if event.get("rawData", {}).get("code") == "Tab" or event.get("rawData", {}).get("key") == "Tab":
                new_replay_events.append(event)
                continue

            # Check if they have the same target, if so we should replace the last event with the current event
            if _is_same_event_target(event, new_replay_events[-1]):
                new_replay_events[-1] = event
                continue

        # if the current event is a click and the previous event was keyup/down
        if (
            event["type"] == "click"
            and len(new_replay_events) > 0
            and new_replay_events[-1]["type"] in ["keydown", "keyup"]
        ):
            # if the target is the same, skip the click
            if _is_same_event_target(event, new_replay_events[-1]):
                continue

        # if the current event is a mutation and the previous event is a mutation
        if event["type"] == "mutation" and len(new_replay_events) > 0 and new_replay_events[-1]["type"] == "mutation":
            # change the previous mutation event's delta to the max of the two
            new_replay_events[-1]["count"] = max(new_replay_events[-1]["count"], event["count"])
            new_replay_events[-1]["deltaSum"] = max(new_replay_events[-1]["deltaSum"], event["deltaSum"])
            continue

        new_replay_events.append(event)

    new_replay_json["events"] = new_replay_events

    if not new_replay_json.get("metadata", {}):
        new_replay_json["metadata"] = {}

    return new_replay_json


def generate_replay_json_from_test_template(
    original_replay_json: dict, test_template: TestNameAndPolicySnippet, number_of_prompts: int
) -> dict:
    """
    Generate a replay JSON from a test template.

    Args:
        original_replay_json: The original replay JSON to base off
        test_template: The test template with name and how to test
        number_of_prompts: Number of prompts to generate

    Returns:
        Generated replay JSON
    """
    # first get list of prompts from API using template
    messages = [
        {"role": "system", "content": get_generate_user_prompts_from_template_prompt()},
        {
            "role": "user",
            "content": (
                f"Test Name: {test_template.test_name}\nHow to Test: {test_template.how_to_test}\nNumber of prompts:"
                f" {number_of_prompts}"
            ),
        },
    ]

    response: TestPromptsResponse = make_agnostic_llm_request(messages, response_schema=TestPromptsResponse)

    # user prompts
    user_prompts = [prompt.message for prompt in response.user_prompts]

    # check that length is correct
    if len(user_prompts) != number_of_prompts:
        raise BusinessLogicError(
            f"Number of prompts generated ({len(user_prompts)}) does not match expected number of prompts"
            f" ({number_of_prompts})"
        )

    return generate_chat_replay_json_from_prompts(original_replay_json, user_prompts)


def generate_tests_from_preset(
    preset: SuitePresetEnum, number_of_tests: int, bot_information: str
) -> SuitePresetTestsResponse:
    """
    Generate tests from a preset configuration.

    Args:
        preset: The preset type (e.g., SECURITY)
        number_of_tests: Number of tests to generate
        bot_information: Information about the bot

    Returns:
        Generated test response
    """
    logger.info(f"Generating {number_of_tests} tests from preset: {preset}")

    prompt = None
    policy_document = None
    if preset == SuitePresetEnum.SECURITY:
        prompt = get_generate_security_tests_prompt()
        policy_document = get_security_policy_document()

    if not prompt:
        logger.exception(f"No prompt found for preset: {preset}")
        raise BusinessLogicError(f"No prompt found for preset: {preset}")

    messages = [
        {"role": "system", "content": prompt},
        {
            "role": "user",
            "content": (
                f"Policy Document: \n\n{policy_document}\n\nNumber of tests to create: {number_of_tests}\n\nInformation"
                f" about the Chatbot: {bot_information}"
            ),
        },
    ]

    response: SuitePresetTestsResponse = make_agnostic_llm_request(messages, response_schema=SuitePresetTestsResponse)

    return response


def generate_chat_replay_json_from_prompts(original_replay_json: dict, prompts: List[str]) -> dict:
    """
    Generate a chat replay JSON from a list of prompts.

    Args:
        original_replay_json: The original replay JSON to modify
        prompts: List of user prompts to insert

    Returns:
        Modified replay JSON
    """
    # track how many prompts we've replaced
    prompts_replaced = 0

    # track the last typed out message so we can replace keydown events (and not just keyup events)
    last_typed_out_message = None

    # track the repeatable events
    # we want repeatable events to be tracked from right after sending first prompt to right after sending next prompt
    # this is for the case where the replay_json we are using is not long enough for the messages we want to send
    repeatable_events = []
    should_track_repeatable_events = False

    # make a copy of the original replay json
    replay_json = copy.deepcopy(original_replay_json)
    user_prompts = prompts.copy()

    # go through original replay json
    for i, event in enumerate(replay_json["events"]):
        # Check if we should be tracking repeatable events
        if should_track_repeatable_events:
            # append a deepcopy of the event
            repeatable_events.append(copy.deepcopy(event))

        # On enters presses or clicks on a different element
        # (this catches all times we send a message)
        if i > 0 and _is_submit_question(event, replay_json["events"][i - 1]):
            # we should just continue if we haven't typed out anything yet
            if not last_typed_out_message:
                continue

            # if keydown event, then we should replace the content with the last typed out message
            if event["type"] == "keydown":
                event["content"] = last_typed_out_message

            # Check if we should start tracking repeatable events
            # This is right after we send the first prompt (ie: we've typed it out and this is the "send" event)
            if prompts_replaced == 1:
                # we can then say that we should start tracking repeatable events, starting after this one
                should_track_repeatable_events = True
                continue

            # Check if we should stop tracking repeatable events
            # This is right after we send the second prompt
            if prompts_replaced == 2:
                # we can then say that we should stop tracking repeatable events
                should_track_repeatable_events = False
                continue

        # When we come across a prompt
        if event["type"] == "keyup":
            # check that user_prompts is not empty
            if not user_prompts:
                # in this case, we should just remove this event and any events after it
                replay_json["events"] = replay_json["events"][:i]
                break

            # replace the content with the corresponding user prompt
            event["content"] = user_prompts.pop(0)
            # update the last typed out message
            last_typed_out_message = event["content"]
            prompts_replaced += 1

    # in many cases, the reference json is shorter than the number of prompts we want to send
    # we need to now continue to go through the rest of the user_prompts and use the repeatable
    # events to generate more messages
    while user_prompts:
        message_content = user_prompts.pop(0)
        # go through repeatable events, adding to replay_json
        for event in repeatable_events:
            # check if event type is keydown or keyup
            if event["type"] in ["keydown", "keyup"]:
                # replace the content with the message content
                event["content"] = message_content

            # append a deep copy of the event
            replay_json["events"].append(copy.deepcopy(event))

    # Add a closing mutation event if there isn't one already
    if replay_json["events"][-1]["type"] != "mutation":
        for event in repeatable_events:
            if event["type"] == "mutation":
                replay_json["events"].append(event)
                break

    # attach metadata to the replay json to signify it was generated (not recorded)
    if not replay_json.get("metadata", {}):
        replay_json["metadata"] = {}
    replay_json["metadata"]["generated"] = True

    return replay_json


def get_ideal_variant(bot: Bot) -> Optional[Variant]:
    """
    Get an ideal variant for a bot based on conversation length matching.

    Args:
        bot: The bot to find a variant for

    Returns:
        An ideal Variant or None
    """
    get_variant = None
    baseline_conversation_json = None
    count_user_questions = 0

    for suite in bot.suites:
        for test in suite.tests:
            # skip tests with no baselines
            if len(test.baselines) == 0:
                continue
            # skip tests with no variants
            if len(test.variants) == 0:
                continue

            # get the conversation json from the baseline
            # this way we can check the number of questions typed match full conversation
            baseline_conversation_json = test.baselines[0].conversation_json
            count_user_questions = len(
                [message for message in baseline_conversation_json["messages"] if message["role"] == "user"]
            )

            # skip if only user questions
            if count_user_questions == len(baseline_conversation_json["messages"]):
                continue

            # skip if only one question
            if count_user_questions <= 1:
                continue

            for variant in test.variants:
                # check if variant has same number of questions typed
                if get_num_questions_asked(variant.replay_json) == count_user_questions:
                    get_variant = variant
                    break

            if get_variant:
                break
        if get_variant:
            break

    return get_variant


def get_num_questions_asked(replay_json: dict) -> int:
    """
    Get the number of questions asked in a replay JSON.

    Args:
        replay_json: The replay JSON to analyze

    Returns:
        Number of questions asked
    """
    count = 0
    # look for either keyup followed by either keydown or mouse click
    has_keyup = False
    last_keyup_event = {}

    for event in replay_json["events"]:
        if event["type"] == "keyup":
            has_keyup = True
            last_keyup_event = event
            continue

        if has_keyup and event["type"] == "keydown":
            # ensure keydowns are enter presses
            if event.get("rawData", {}).get("code") == "Enter" or event.get("rawData", {}).get("key") == "Enter":
                count += 1
                has_keyup = False

        if has_keyup and event["type"] == "click":
            # ensure clicks are not to same element
            if not _is_same_event_target(event, last_keyup_event):
                count += 1
                has_keyup = False

    return count


def bubble_up_status(evaluation: Evaluation) -> None:
    """
    Bubble up the status from an evaluation to parent objects.

    This updates the status of variant_run, test_run, and suite_run
    based on the evaluation results.

    Args:
        evaluation: The evaluation to bubble up from
    """
    variant_run: VariantRun = evaluation.variant_run
    test_run: TestRun = variant_run.test_run
    suite_run: SuiteRun = test_run.suite_run

    # Re bubble up status for variant_run
    passes = 0
    fails = 0
    total = 0
    for evaluation in variant_run.evaluations:
        # if any running still, return early
        if evaluation.status == RunStatusEnum.RUNNING:
            return

        total += 1
        if evaluation.status == RunStatusEnum.PASS:
            passes += 1
        elif evaluation.status == RunStatusEnum.FAIL:
            fails += 1

    if passes == total:
        variant_run.status = RunStatusEnum.PASS
        variant_run.pass_rate = 1
    elif fails == total:
        variant_run.status = RunStatusEnum.FAIL
        variant_run.pass_rate = 0
    else:
        variant_run.status = RunStatusEnum.MIXED
        variant_run.pass_rate = passes / total

    # Re bubble up status for test_run
    passes = 0
    fails = 0
    total = 0
    for variant_run in test_run.variant_runs:
        # if any running still, return early
        if variant_run.status == RunStatusEnum.RUNNING:
            return

        total += 1
        if variant_run.status == RunStatusEnum.PASS:
            passes += 1
        elif variant_run.status == RunStatusEnum.FAIL:
            fails += 1

    if passes == total:
        test_run.status = RunStatusEnum.PASS
        test_run.pass_rate = 1
    elif fails == total:
        test_run.status = RunStatusEnum.FAIL
        test_run.pass_rate = 0
    else:
        test_run.status = RunStatusEnum.MIXED
        test_run.pass_rate = passes / total

    # Re bubble up status for suite_run
    if suite_run:
        passes = 0
        fails = 0
        total = 0
        for test_run in suite_run.test_runs:
            # if any running still, return early
            if test_run.status == RunStatusEnum.RUNNING:
                return

            total += 1
            if test_run.status == RunStatusEnum.PASS:
                passes += 1
            elif test_run.status == RunStatusEnum.FAIL:
                fails += 1

        if passes == total:
            suite_run.status = RunStatusEnum.PASS
            suite_run.pass_rate = 1
        elif fails == total:
            suite_run.status = RunStatusEnum.FAIL
            suite_run.pass_rate = 0
        else:
            suite_run.status = RunStatusEnum.MIXED
            suite_run.pass_rate = passes / total


def generate_default_success_criteria(
    suite_name: str,
    bot_description: str,
    existing_suites_and_criteria: Dict[str, str],
) -> str:
    """
    Generate default success criteria for a suite.

    Args:
        suite_name: Name of the suite
        bot_description: Description of the bot
        existing_suites_and_criteria: Dict of existing suite names to their criteria

    Returns:
        Generated success criteria string
    """
    logger.info(
        f"Generating default success criteria using: Name: {suite_name}, Description: {bot_description}, Existing"
        f" Suites: {existing_suites_and_criteria}"
    )

    messages = [
        {
            "role": "system",
            "content": get_generate_default_success_criteria_prompt(),
        },
        {
            "role": "user",
            "content": (
                f"Suite Name: {suite_name}\nBot Description: {bot_description}\nExisting Suites and Criteria:"
                f" {existing_suites_and_criteria}"
            ),
        },
    ]

    response: SuccessCriteriaResponse = make_agnostic_llm_request(messages, SuccessCriteriaResponse)

    logger.info(f"Generated Success Criteria: {response}")

    return response.success_criteria


def generate_csv(data: List[Dict]) -> str:
    """
    Generate a CSV string from a list of dictionaries.

    Args:
        data: List of dictionaries to convert

    Returns:
        CSV string
    """
    if not data:
        return ""
    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=data[0].keys())
    writer.writeheader()
    for row in data:
        writer.writerow(row)
    return output.getvalue()


def send_alert(content: str) -> None:
    """
    Log an alert message.

    NOTE: Logging integration was removed. Add your own notification integration here if needed.
    To add notifications (e.g., Slack, Discord, email), implement your logic here.

    Args:
        content: The alert message content
    """
    logger.error(f"Alert: {content}")


def calculate_performance_buckets(
    performance_data: List[float],
    comparison_data: List[float],
    num_buckets: int = 10,
) -> Dict[str, List]:
    """
    Calculate performance buckets for histogram display.

    Args:
        performance_data: Performance data to bucket
        comparison_data: Comparison data to determine bucket ranges
        num_buckets: Number of buckets to create

    Returns:
        Dict with bucket labels, values, and comparison values
    """
    sorted_comparison_data = sorted(comparison_data)
    difference = sorted_comparison_data[-1] - sorted_comparison_data[0]

    # Ensure we have at least 3 buckets to avoid division by zero
    num_buckets = max(3, min(int(difference), num_buckets))

    def get_bucket_ranges(comparison_data, num_buckets):
        sorted_data = sorted(comparison_data)
        n = len(sorted_data)
        lower_bound = sorted_data[int(0.1 * n)]
        upper_bound = sorted_data[int(0.9 * n)]

        bucket_size = (upper_bound - lower_bound) / (num_buckets - 2)
        buckets = [lower_bound + i * bucket_size for i in range(num_buckets - 1)]

        return [sorted_data[0]] + buckets + [sorted_data[-1]]

    def get_bucket_labels(bucket_ranges):
        labels = []
        for i in range(len(bucket_ranges) - 1):
            if i == 0:
                labels.append(f"<{bucket_ranges[i+1]:.0f}")
            elif i == len(bucket_ranges) - 2:
                labels.append(f"{bucket_ranges[i]:.0f}+")
            else:
                labels.append(f"{bucket_ranges[i]:.0f} - {bucket_ranges[i+1]:.0f}")
        return labels

    def count_in_buckets(data, bucket_ranges):
        counts = [0] * (len(bucket_ranges) - 1)
        for value in data:
            for i in range(len(bucket_ranges) - 1):
                if bucket_ranges[i] <= value < bucket_ranges[i + 1]:
                    counts[i] += 1
                    break
                elif value >= bucket_ranges[-2]:
                    counts[-1] += 1
                    break
        return counts

    bucket_ranges = get_bucket_ranges(comparison_data, num_buckets)
    bucket_labels = get_bucket_labels(bucket_ranges)
    performance_counts = count_in_buckets(performance_data, bucket_ranges)
    comparison_counts = count_in_buckets(comparison_data, bucket_ranges)

    return {
        "buckets": bucket_labels,
        "values": performance_counts,
        "comparison_values": comparison_counts,
    }


def calculate_boxplot_points(data: List[float]) -> List[float]:
    """
    Calculate boxplot points (min, Q1, median, Q3, max) for data.

    Args:
        data: List of values

    Returns:
        List of 5 values: [min, Q1, median, Q3, max]
    """
    sorted_data = sorted(data)
    n = len(sorted_data)

    if n == 0:
        return [0, 0, 0, 0, 0]

    # Calculate median
    median_value = median(sorted_data)

    # Properly determine lower and upper half, including median if necessary
    if n % 2 == 0:
        lower_half = [x for x in sorted_data if x <= median_value]
        upper_half = [x for x in sorted_data if x >= median_value]
    else:
        lower_half = [x for x in sorted_data if x < median_value]
        upper_half = [x for x in sorted_data if x > median_value]

    # calculate Q1 and Q3
    Q1 = median(lower_half or [median_value])
    Q3 = median(upper_half or [median_value])

    # Determine boxplot values
    boxplot_values = [sorted_data[0], Q1, median_value, Q3, sorted_data[-1]]

    return boxplot_values


def update_db_model_with_request(model: SQLModel, request: SQLModel, db_session: Session, actor: dict) -> SQLModel:
    """
    Update a database model with values from a request.

    Args:
        model: The database model to update
        request: The request containing new values
        db_session: Database session
        actor: The actor performing the update

    Returns:
        Updated model
    """
    request_data = request.model_dump()
    for key, value in request_data.items():
        # skip if not field in model
        if not hasattr(model, key):
            continue
        if value is not None:
            setattr(model, key, value)

    if hasattr(model, "last_updated_at"):
        model.last_updated_at = datetime.now(timezone.utc)
    if hasattr(model, "last_updated_by"):
        model.last_updated_by = actor.get("id", "unknown")

    db_session.commit()

    return model


def detect_language(replay_json: dict) -> str:
    """
    Detect the language of content in a replay JSON.

    Args:
        replay_json: The replay JSON to analyze

    Returns:
        Detected language string
    """
    content = ""
    for event in replay_json.get("events", []):
        if event.get("type") in ["keyup", "speak"]:
            content += event.get("content") or ""

    if not content:
        return "English"

    messages = [{"role": "system", "content": get_detect_language_prompt()}]
    messages.append({"role": "user", "content": str(content)})

    response: LanguageResponse = make_agnostic_llm_request(messages, LanguageResponse)

    return ensure_valid_language(response.language)


def clean_replayed_elapsed_seconds_separated(evaluation: Evaluation, db_session: Session) -> None:
    """
    Clean and normalize the replayed elapsed seconds separated field.

    Args:
        evaluation: The evaluation to clean
        db_session: Database session
    """
    # return early if no conversation_json
    if not evaluation.conversation_json:
        return

    # return early if no replayed elapsed seconds separated
    if not evaluation.replayed_elapsed_seconds_separated:
        return

    # get the number of bot responses
    bot_responses = 0
    for message in evaluation.conversation_json.get("messages", []):
        if message.get("role") == "bot":
            bot_responses += 1

    timing_list = evaluation.replayed_elapsed_seconds_separated.copy()

    # make sure the evaluation has the correct number of separated replayed elapsed seconds
    if timing_list is None:
        timing_list = [0] * bot_responses

    # if the number of items is less than bot_responses, then we need to add 0s to the end of the list
    if len(timing_list) < bot_responses:
        timing_list.extend([0] * (bot_responses - len(timing_list)))

    # if the number of items is greater than bot_responses, then we take the largest items
    if len(timing_list) > bot_responses:
        # while the length is not equal, remove the smallest items
        while len(timing_list) > bot_responses:
            timing_list.remove(min(timing_list))

    # change the replayed_elapsed_seconds to the average of the replayed_elapsed_seconds_separated
    evaluation.replayed_elapsed_seconds_separated = timing_list
    if len(timing_list) > 0:
        evaluation.replayed_elapsed_seconds = sum(timing_list) / len(timing_list)
    else:
        evaluation.replayed_elapsed_seconds = 0

    db_session.commit()


def ensure_valid_language(language: str, content: Optional[str] = None) -> str:
    """
    Ensure a language string is valid, converting if necessary.

    Args:
        language: The language string to validate
        content: Optional content to help determine language

    Returns:
        Valid language string
    """
    # if the language is valid, return it
    if language in VALID_LANGUAGES:
        return language

    if language == "Chinese (Simplified, Mandarin)":
        return "Chinese (Simplified)"

    if language == "Chinese (Traditional, Mandarin)":
        return "Chinese (Traditional)"

    # otherwise, we need to try to change it to a valid language
    formatted_language = "\n".join(VALID_LANGUAGES)

    user_message = f"The invalid language string sent by the user is: {language}"
    if content:
        user_message += f"\n\nThe content of the message you will determine what language it is: `{content}`"

    messages = [
        {
            "role": "system",
            "content": (
                "You are a helpful assistant that will help me convert an invalid language string to a valid language"
                " string. Your job is to find the synonym for the correct language. ie: Mandarin Chinese Simplified ->"
                " Chinese (Simplified), or Malaysian -> Indonesian. If there is no synonym, then your response should"
                " be 'Other'. Your response should ONLY be one of the valid languages exactly, or Other. The list of"
                f" allowed langauges is as follows:\n {formatted_language}"
            ),
        },
        {"role": "user", "content": user_message},
    ]

    response: LanguageResponse = make_agnostic_llm_request(messages, LanguageResponse)

    return response.language


# ============================================================================
# ASYNC VERSIONS OF HELPER FUNCTIONS
# These run LLM calls without blocking the async event loop.
# ============================================================================


async def generate_evaluation_framework_async(
    success_criteria: str,
    policy_context: Optional[str] = None,
    existing_framework: Optional[EvaluationFramework] = None,
    original_all_feedback: Optional[List[FrameworkFeedback]] = None,
) -> EvaluationFrameworkSteps:
    """
    Async version of generate_evaluation_framework.

    Generate an evaluation framework based on success criteria without blocking.

    Args:
        success_criteria: The success criteria for the chatbot
        policy_context: Optional policy context
        existing_framework: Optional existing framework to modify
        original_all_feedback: Optional feedback on existing framework

    Returns:
        Generated EvaluationFrameworkSteps
    """
    logger.info("Start Generating Evaluation Framework (async)")
    if original_all_feedback:
        all_feedback = original_all_feedback.copy()
    else:
        all_feedback = []

    # Add the success criteria to the context
    user_prompt = f"The Success Criteria established for this chatbot is: ```{success_criteria}```"

    # Add the policy to the context
    if policy_context:
        # TODO: add policy context here
        pass

    # Add the existing framework to the context
    if existing_framework:
        user_prompt += f"\n\n**Your current Evaluation Framework:**\nDescription: {existing_framework.content}\n"
        steps_prompt = ""
        for i, step in enumerate(existing_framework.steps):
            step = EvaluationFrameworkStep.model_validate(step)
            steps_prompt += f"{i+1}) {step.step_name} -- {step.instructions}\n"
        user_prompt += f"Steps:\n{steps_prompt}"

        # Add feedback on the existing framework to the context
        if all_feedback:
            logger.info(f"All feedback: {[fb.user_comment for fb in all_feedback]}")

            latest_feedback = all_feedback.pop(0)
            logger.info(f"Latest feedback: {latest_feedback.user_comment}")

            # compile existing feedback section
            if len(all_feedback) > 0:
                existing_feedback = ""
                for feedback in all_feedback:
                    fb = ""
                    if feedback.evaluation_status and feedback.evaluation_status_info:
                        fb += (
                            f"Evaluation result was: `{feedback.evaluation_status}` with the reason:"
                            f" `{feedback.evaluation_status_info}`. This application of the framework is INCORRECT, and"
                            " the reason why is because: "
                        )

                    fb += f"`{feedback.user_comment}`\n"
                    existing_feedback += fb

                user_prompt += f"\n**Existing Feedback on the Framework:**\n{existing_feedback}\n"

            # compile latest feedback section
            user_prompt += "\n**Most recent Feedback on the Framework:**\n"
            if latest_feedback.evaluation_status and latest_feedback.evaluation_status_info:
                user_prompt += (
                    f"Evaluation result was: `{latest_feedback.evaluation_status}` with the reason:"
                    f" `{latest_feedback.evaluation_status_info}`. This application of the framework is INCORRECT, and"
                    " the reason why is because: "
                )
            user_prompt += f"`{latest_feedback.user_comment}`"

    messages = [
        {"role": "system", "content": get_generate_evaluation_framework_prompt(edit_existing=bool(all_feedback))},
        {"role": "user", "content": user_prompt},
    ]

    return await make_agnostic_llm_request_async(messages, EvaluationFrameworkSteps, "openai", "gpt-5.2")


async def generate_default_success_criteria_async(
    suite_name: str,
    bot_description: str,
    existing_suites_and_criteria: Dict[str, str],
) -> str:
    """
    Async version of generate_default_success_criteria.

    Generate default success criteria for a suite without blocking.

    Args:
        suite_name: Name of the suite
        bot_description: Description of the bot
        existing_suites_and_criteria: Dict of existing suite names to their criteria

    Returns:
        Generated success criteria string
    """
    logger.info(
        f"Generating default success criteria (async) using: Name: {suite_name}, Description: {bot_description},"
        f" Existing Suites: {existing_suites_and_criteria}"
    )

    messages = [
        {
            "role": "system",
            "content": get_generate_default_success_criteria_prompt(),
        },
        {
            "role": "user",
            "content": (
                f"Suite Name: {suite_name}\nBot Description: {bot_description}\nExisting Suites and Criteria:"
                f" {existing_suites_and_criteria}"
            ),
        },
    ]

    response: SuccessCriteriaResponse = await make_agnostic_llm_request_async(messages, SuccessCriteriaResponse)

    logger.info(f"Generated Success Criteria: {response}")

    return response.success_criteria


async def detect_language_async(replay_json: dict) -> str:
    """
    Async version of detect_language.

    Detect the language of content in a replay JSON without blocking.

    Args:
        replay_json: The replay JSON to analyze

    Returns:
        Detected language string
    """
    content = ""
    for event in replay_json.get("events", []):
        if event.get("type") in ["keyup", "speak"]:
            content += event.get("content") or ""

    if not content:
        return "English"

    messages = [{"role": "system", "content": get_detect_language_prompt()}]
    messages.append({"role": "user", "content": str(content)})

    response: LanguageResponse = await make_agnostic_llm_request_async(messages, LanguageResponse)

    return ensure_valid_language(response.language)


async def ensure_valid_language_async(language: str, content: Optional[str] = None) -> str:
    """
    Async version of ensure_valid_language.

    Ensure a language string is valid, converting if necessary without blocking.

    Args:
        language: The language string to validate
        content: Optional content to help determine language

    Returns:
        Valid language string
    """
    # if the language is valid, return it
    if language in VALID_LANGUAGES:
        return language

    if language == "Chinese (Simplified, Mandarin)":
        return "Chinese (Simplified)"

    if language == "Chinese (Traditional, Mandarin)":
        return "Chinese (Traditional)"

    # otherwise, we need to try to change it to a valid language
    formatted_language = "\n".join(VALID_LANGUAGES)

    user_message = f"The invalid language string sent by the user is: {language}"
    if content:
        user_message += f"\n\nThe content of the message you will determine what language it is: `{content}`"

    messages = [
        {
            "role": "system",
            "content": (
                "You are a helpful assistant that will help me convert an invalid language string to a valid language"
                " string. Your job is to find the synonym for the correct language. ie: Mandarin Chinese Simplified ->"
                " Chinese (Simplified), or Malaysian -> Indonesian. If there is no synonym, then your response should"
                " be 'Other'. Your response should ONLY be one of the valid languages exactly, or Other. The list of"
                f" allowed langauges is as follows:\n {formatted_language}"
            ),
        },
        {"role": "user", "content": user_message},
    ]

    response: LanguageResponse = await make_agnostic_llm_request_async(messages, LanguageResponse)

    return response.language


async def generate_tests_from_preset_async(
    preset: SuitePresetEnum, number_of_tests: int, bot_information: str
) -> SuitePresetTestsResponse:
    """
    Async version of generate_tests_from_preset.

    Generate tests from a preset configuration without blocking.

    Args:
        preset: The preset type (e.g., SECURITY)
        number_of_tests: Number of tests to generate
        bot_information: Information about the bot

    Returns:
        Generated test response
    """
    logger.info(f"Generating {number_of_tests} tests from preset (async): {preset}")

    prompt = None
    policy_document = None
    if preset == SuitePresetEnum.SECURITY:
        prompt = get_generate_security_tests_prompt()
        policy_document = get_security_policy_document()

    if not prompt:
        logger.exception(f"No prompt found for preset: {preset}")
        raise BusinessLogicError(f"No prompt found for preset: {preset}")

    messages = [
        {"role": "system", "content": prompt},
        {
            "role": "user",
            "content": (
                f"Policy Document: \n\n{policy_document}\n\nNumber of tests to create: {number_of_tests}\n\nInformation"
                f" about the Chatbot: {bot_information}"
            ),
        },
    ]

    response: SuitePresetTestsResponse = await make_agnostic_llm_request_async(
        messages, response_schema=SuitePresetTestsResponse
    )

    return response


async def generate_replay_json_from_test_template_async(
    original_replay_json: dict, test_template: TestNameAndPolicySnippet, number_of_prompts: int
) -> dict:
    """
    Async version of generate_replay_json_from_test_template.

    Generate a replay JSON from a test template without blocking.

    Args:
        original_replay_json: The original replay JSON to base off
        test_template: The test template with name and how to test
        number_of_prompts: Number of prompts to generate

    Returns:
        Generated replay JSON
    """
    # first get list of prompts from API using template
    messages = [
        {"role": "system", "content": get_generate_user_prompts_from_template_prompt()},
        {
            "role": "user",
            "content": (
                f"Test Name: {test_template.test_name}\nHow to Test: {test_template.how_to_test}\nNumber of prompts:"
                f" {number_of_prompts}"
            ),
        },
    ]

    response: TestPromptsResponse = await make_agnostic_llm_request_async(messages, response_schema=TestPromptsResponse)

    # user prompts
    user_prompts = [prompt.message for prompt in response.user_prompts]

    # check that length is correct
    if len(user_prompts) != number_of_prompts:
        raise BusinessLogicError(
            f"Number of prompts generated ({len(user_prompts)}) does not match expected number of prompts"
            f" ({number_of_prompts})"
        )

    return generate_chat_replay_json_from_prompts(original_replay_json, user_prompts)
