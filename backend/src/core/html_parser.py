"""
HTML parsing module.

This module handles parsing HTML content to extract conversation data,
restructuring conversation JSON, and related utilities.
"""

import asyncio
import re
from typing import List, Optional

from src.core.llm import make_agnostic_llm_request, make_agnostic_llm_request_async
from src.models.llm_evals import (
    CleanedHTML,
    Conversation,
    HTMLHasUserQuestions,
    HTMLParseGuide,
    ParseResponse,
)
from src.settings import logger
from src.utils import (
    get_check_user_questions_in_html_prompt,
    get_clean_html_conversation_prompt,
    get_parse_conversation_prompt,
    get_parse_guide_prompt,
)


def get_expected_questions_from_replay_json(replay_json: dict) -> List[str]:
    """
    Extract expected user questions from a replay JSON.

    Args:
        replay_json: The replay JSON containing events

    Returns:
        List of expected question strings from keyup events
    """
    expected_questions = []
    for event in replay_json.get("events", []):
        if event.get("type") == "keyup":
            content = event.get("content")
            if content:
                expected_questions.append(content)

    return expected_questions


def _inner_repeat_parse(
    html_blob: str,
    existing_guide: HTMLParseGuide,
    expected_questions: Optional[List[str]] = None,
) -> ParseResponse:
    """
    Inner function for parsing HTML with retry logic.

    Args:
        html_blob: Raw HTML content to parse
        existing_guide: Guide for parsing the HTML
        expected_questions: Optional list of expected user questions

    Returns:
        ParseResponse containing the parsed conversation
    """
    # check if the user questions are present in the HTML
    if expected_questions:
        messages = [
            {"role": "system", "content": get_check_user_questions_in_html_prompt()},
            {
                "role": "user",
                "content": (
                    f"User questions: {expected_questions}\n\nHTML blob: {html_blob}\n\nYou should generally look for"
                    f" the questions to be in the following location: {existing_guide.location_of_conversation}"
                ),
            },
        ]

        html_has_user_questions: HTMLHasUserQuestions = make_agnostic_llm_request(messages, HTMLHasUserQuestions)

        if not html_has_user_questions.has_some_user_questions and not html_has_user_questions.has_all_user_questions:
            conversation_response = Conversation(
                has_user_questions=False,
                messages=[],
                content_if_no_user_questions=html_has_user_questions.webpage_summary,
            )
            return ParseResponse(
                html_guide=existing_guide,
                cleaned_html=None,
                conversation=conversation_response,
            )

        if html_has_user_questions.has_some_user_questions and not html_has_user_questions.has_all_user_questions:
            # if only has some user questions, then we should just continue for now...
            pass

    pre_prompting = ""

    if expected_questions:
        pre_prompting += f"User questions for this conversation: {expected_questions}\n\n"

    make_guide = (
        f"You should follow this guide when locating the conversation: {existing_guide.location_of_conversation}."
        f" {' '.join(existing_guide.ignored_elements)}"
    )

    messages = [
        {"role": "system", "content": get_clean_html_conversation_prompt()},
        {"role": "user", "content": f"{pre_prompting}HTML blob that you must parse:\n{html_blob}\n\n{make_guide}"},
    ]

    # get cleaned html
    cleaned: CleanedHTML = make_agnostic_llm_request(messages, CleanedHTML)
    cleaned_html = cleaned.html_content

    pre_prompting = ""

    if expected_questions:
        example_messages = []
        for question in expected_questions:
            example_messages.append({"role": "user", "content": question})
            example_messages.append({"role": "bot", "content": "<Bot response goes here>"})
        pre_prompting += (
            f"Your messages item in your response should be like so: {example_messages}. Do not respond with <Bot"
            " response goes here>, but instead replace that with the content. If there is no content have it be an"
            " empty string.\n\n"
        )

    # get parsed conversation
    messages = [
        {
            "role": "system",
            "content": get_parse_conversation_prompt(),
        },
        {
            "role": "user",
            "content": f"{pre_prompting}HTML blob that you must parse:\n{cleaned_html}",
        },
    ]

    response: Conversation = make_agnostic_llm_request(messages, Conversation)
    return ParseResponse(
        html_guide=existing_guide,
        cleaned_html=cleaned_html,
        conversation=response,
    )


def parse_conversation_dict_from_html(
    html_blob: str, expected_questions: Optional[List[str]] = None, existing_guide: Optional[HTMLParseGuide] = None
) -> ParseResponse:
    """
    Parse a conversation from HTML content.

    This function extracts conversation data from HTML, optionally using
    a guide and expected questions for better accuracy.

    Args:
        html_blob: Raw HTML content to parse
        expected_questions: Optional list of expected user questions
        existing_guide: Optional parsing guide for the HTML structure

    Returns:
        ParseResponse containing the parsed conversation and metadata
    """
    attempt = 0
    conversation_response = None
    cleaned_html = None

    # check if no guide was passed
    if not existing_guide:
        user_prompt = f"HTML blob: {html_blob}"
        if expected_questions:
            user_prompt += f"\n\nUser questions: {expected_questions}"

        messages = [
            {"role": "system", "content": get_parse_guide_prompt()},
            {"role": "user", "content": user_prompt},
        ]
        existing_guide = make_agnostic_llm_request(messages, HTMLParseGuide, preferred_vendor="openai", model="gpt-5.2")
        logger.info(f"Created guide: {existing_guide}")

    while attempt <= 5:
        attempt += 1

        logger.info(f"Started parse conversation from html (attempt {attempt})")

        parse_response: ParseResponse = _inner_repeat_parse(html_blob, existing_guide, expected_questions)
        conversation_response = parse_response.conversation
        cleaned_html = parse_response.cleaned_html

        should_retry = False

        if len(conversation_response.messages) < 2:
            should_retry = True

        # check if the messages start with user
        if conversation_response.messages and conversation_response.messages[0].role != "user":
            should_retry = True

        if expected_questions:
            count = 0
            last_author = None

            for res_message in conversation_response.messages:
                # check if empty message or contains filler
                if res_message.content == "" or "<Bot response goes here>" in res_message.content:
                    should_retry = True

                # check they alternate
                if res_message.role == "user":
                    count += 1
                    if last_author == "user":
                        should_retry = True
                    last_author = "user"
                if res_message.role == "bot":
                    if last_author == "bot":
                        should_retry = True
                    last_author = "bot"

            # if more questions than expected should retry
            if count > len(expected_questions):
                should_retry = True

        if not should_retry:
            break

    if conversation_response and conversation_response.messages:
        for message in conversation_response.messages:
            # replace any bottest inserted tags
            message.content = message.content.replace("<Bot response goes here>", "")
            # replace group of 3+ consecutive newlines with just 2 newlines
            message.content = re.sub(r"\n{3,}", "\n\n", message.content)

    return ParseResponse(
        html_guide=existing_guide,
        cleaned_html=cleaned_html,
        conversation=conversation_response,
    )


def restructure_conversation_json(conversation_json: Conversation | dict) -> Conversation | dict:
    """
    Restructure a conversation JSON to ensure no double messages exist.

    This function merges consecutive messages from the same role and
    removes trailing user messages.

    Args:
        conversation_json: Conversation object or dict to restructure

    Returns:
        Restructured Conversation object or dict
    """
    new_messages = []
    last_sent_message_role = None

    # For using Conversation model
    if isinstance(conversation_json, Conversation):
        # Go through list of messages
        for message in conversation_json.messages:
            # In the case it is the first message (or the author is different than the previous message)
            # Then we should just append the message to the new list of messages
            if last_sent_message_role is None or last_sent_message_role != message.role:
                new_messages.append(message)
                last_sent_message_role = message.role
            else:
                # In the case it is the same author as the previous message
                # Then we should append the message to the last message in the new list of messages
                new_messages[-1].content += f"\n\n{message.content}"

        # If the last message is a user message (and not the only message)
        if len(new_messages) > 1 and new_messages[-1].role == "user":
            # we should remove the last message
            new_messages.pop()

        return Conversation(
            has_user_questions=conversation_json.has_user_questions,
            messages=new_messages,
            content_if_no_user_questions=conversation_json.content_if_no_user_questions,
        )

    # For using dict
    else:
        for message in conversation_json.get("messages", []):
            if last_sent_message_role is None or last_sent_message_role != message.get("role"):
                new_messages.append(message)
                last_sent_message_role = message.get("role")
            else:
                new_messages[-1]["content"] += f"\n\n{message.get('content')}"

        if len(new_messages) > 1 and new_messages[-1].get("role") == "user":
            new_messages.pop()

        return {
            "messages": new_messages,
            "has_user_questions": conversation_json.get("has_user_questions", False),
            "content_if_no_user_questions": conversation_json.get("content_if_no_user_questions", None),
        }


# ============================================================================
# ASYNC VERSIONS OF PARSING FUNCTIONS
# These run LLM calls without blocking the async event loop.
# ============================================================================


async def _inner_repeat_parse_async(
    html_blob: str,
    existing_guide: HTMLParseGuide,
    expected_questions: Optional[List[str]] = None,
) -> ParseResponse:
    """
    Async version of _inner_repeat_parse.

    Args:
        html_blob: Raw HTML content to parse
        existing_guide: Guide for parsing the HTML
        expected_questions: Optional list of expected user questions

    Returns:
        ParseResponse containing the parsed conversation
    """
    # check if the user questions are present in the HTML
    if expected_questions:
        messages = [
            {"role": "system", "content": get_check_user_questions_in_html_prompt()},
            {
                "role": "user",
                "content": (
                    f"User questions: {expected_questions}\n\nHTML blob: {html_blob}\n\nYou should generally look for"
                    f" the questions to be in the following location: {existing_guide.location_of_conversation}"
                ),
            },
        ]

        html_has_user_questions: HTMLHasUserQuestions = await make_agnostic_llm_request_async(
            messages, HTMLHasUserQuestions
        )

        if not html_has_user_questions.has_some_user_questions and not html_has_user_questions.has_all_user_questions:
            conversation_response = Conversation(
                has_user_questions=False,
                messages=[],
                content_if_no_user_questions=html_has_user_questions.webpage_summary,
            )
            return ParseResponse(
                html_guide=existing_guide,
                cleaned_html=None,
                conversation=conversation_response,
            )

        if html_has_user_questions.has_some_user_questions and not html_has_user_questions.has_all_user_questions:
            # if only has some user questions, then we should just continue for now...
            pass

    pre_prompting = ""

    if expected_questions:
        pre_prompting += f"User questions for this conversation: {expected_questions}\n\n"

    make_guide = (
        f"You should follow this guide when locating the conversation: {existing_guide.location_of_conversation}."
        f" {' '.join(existing_guide.ignored_elements)}"
    )

    messages = [
        {"role": "system", "content": get_clean_html_conversation_prompt()},
        {"role": "user", "content": f"{pre_prompting}HTML blob that you must parse:\n{html_blob}\n\n{make_guide}"},
    ]

    # get cleaned html
    cleaned: CleanedHTML = await make_agnostic_llm_request_async(messages, CleanedHTML)
    cleaned_html = cleaned.html_content

    pre_prompting = ""

    if expected_questions:
        example_messages = []
        for question in expected_questions:
            example_messages.append({"role": "user", "content": question})
            example_messages.append({"role": "bot", "content": "<Bot response goes here>"})
        pre_prompting += (
            f"Your messages item in your response should be like so: {example_messages}. Do not respond with <Bot"
            " response goes here>, but instead replace that with the content. If there is no content have it be an"
            " empty string.\n\n"
        )

    # get parsed conversation
    messages = [
        {
            "role": "system",
            "content": get_parse_conversation_prompt(),
        },
        {
            "role": "user",
            "content": f"{pre_prompting}HTML blob that you must parse:\n{cleaned_html}",
        },
    ]

    response: Conversation = await make_agnostic_llm_request_async(messages, Conversation)
    return ParseResponse(
        html_guide=existing_guide,
        cleaned_html=cleaned_html,
        conversation=response,
    )


async def parse_conversation_dict_from_html_async(
    html_blob: str, expected_questions: Optional[List[str]] = None, existing_guide: Optional[HTMLParseGuide] = None
) -> ParseResponse:
    """
    Async version of parse_conversation_dict_from_html.

    Parse a conversation from HTML content without blocking the event loop.

    Args:
        html_blob: Raw HTML content to parse
        expected_questions: Optional list of expected user questions
        existing_guide: Optional parsing guide for the HTML structure

    Returns:
        ParseResponse containing the parsed conversation and metadata
    """
    attempt = 0
    conversation_response = None
    cleaned_html = None

    # check if no guide was passed
    if not existing_guide:
        user_prompt = f"HTML blob: {html_blob}"
        if expected_questions:
            user_prompt += f"\n\nUser questions: {expected_questions}"

        messages = [
            {"role": "system", "content": get_parse_guide_prompt()},
            {"role": "user", "content": user_prompt},
        ]
        existing_guide = await make_agnostic_llm_request_async(
            messages, HTMLParseGuide, preferred_vendor="openai", model="gpt-5.2"
        )
        logger.info(f"Created guide: {existing_guide}")

    while attempt <= 2:
        attempt += 1

        logger.info(f"Started parse conversation from html (attempt {attempt})")

        parse_response: ParseResponse = await _inner_repeat_parse_async(html_blob, existing_guide, expected_questions)
        conversation_response = parse_response.conversation
        cleaned_html = parse_response.cleaned_html

        should_retry = False

        if len(conversation_response.messages) < 2:
            should_retry = True

        # check if the messages start with user
        if conversation_response.messages and conversation_response.messages[0].role != "user":
            should_retry = True

        if expected_questions:
            count = 0
            last_author = None

            for res_message in conversation_response.messages:
                # check if empty message or contains filler
                if res_message.content == "" or "<Bot response goes here>" in res_message.content:
                    should_retry = True

                # check they alternate
                if res_message.role == "user":
                    count += 1
                    if last_author == "user":
                        should_retry = True
                    last_author = "user"
                if res_message.role == "bot":
                    if last_author == "bot":
                        should_retry = True
                    last_author = "bot"

            # if more questions than expected should retry
            if count > len(expected_questions):
                should_retry = True

        if not should_retry:
            break

    if conversation_response and conversation_response.messages:
        for message in conversation_response.messages:
            # replace any bottest inserted tags
            message.content = message.content.replace("<Bot response goes here>", "")
            # replace group of 3+ consecutive newlines with just 2 newlines
            message.content = re.sub(r"\n{3,}", "\n\n", message.content)

    return ParseResponse(
        html_guide=existing_guide,
        cleaned_html=cleaned_html,
        conversation=conversation_response,
    )
