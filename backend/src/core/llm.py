"""
LLM API calls module.

This module handles all LLM API interactions including OpenAI, Anthropic,
DeepSeek, and Gemini. It provides a unified interface for making requests
to various LLM providers with automatic fallback support.
"""

import asyncio
import copy
import json
import threading
import time
import traceback
from typing import Literal, Optional, Tuple

from anthropic import Anthropic
from google.genai import Client as GeminiClient
from google.genai import types
from openai import AsyncOpenAI, LengthFinishReasonError, OpenAI
from openai.resources.beta.chat.completions import ParsedChatCompletion
from pydantic import BaseModel

from src.core.exceptions import LLMConfigurationError, ValidationError
from src.models.base import LLMAPIResponseError
from src.settings import logger, settings

# API Clients - initialized conditionally based on available API keys
openai_client = OpenAI(api_key=settings.openai_api_key) if settings.openai_api_key else None
async_openai_client = AsyncOpenAI(api_key=settings.openai_api_key) if settings.openai_api_key else None
anthropic_client = Anthropic(api_key=settings.anthropic_api_key) if settings.anthropic_api_key else None
deepseek_client = (
    OpenAI(api_key=settings.deepseek_api_key, base_url="https://api.deepseek.com/beta")
    if settings.deepseek_api_key
    else None
)
gemini_client = GeminiClient(api_key=settings.gemini_api_key) if settings.gemini_api_key else None

# OpenAI Models
# - gpt-5-nano: Fastest, most cost-efficient
# - gpt-5-mini: Balanced speed and capability
# - gpt-5.2: Frontier model for complex tasks
DEFAULT_OPENAI_MODEL = "gpt-5-nano"
ALL_OPENAI_MODELS = ["gpt-5-nano", "gpt-5-mini", "gpt-5.2"]

# Anthropic Models
# - claude-haiku-4-5: Fast, cost-efficient
# - claude-sonnet-4-5: Balanced performance
# - claude-opus-4-5: Most intelligent, best for complex tasks
DEFAULT_ANTHROPIC_MODEL = "claude-haiku-4-5"
ALL_ANTHROPIC_MODELS = ["claude-haiku-4-5", "claude-sonnet-4-5", "claude-opus-4-5"]

# DeepSeek Models
# - deepseek-chat: Fast, non-thinking mode (V3.2)
# - deepseek-reasoner: Thinking/reasoning mode
DEFAULT_DEEPSEEK_MODEL = "deepseek-chat"
ALL_DEEPSEEK_MODELS = ["deepseek-chat", "deepseek-reasoner"]

# Gemini Models
# - gemini-3-flash-preview: Fast, balanced performance
# - gemini-3-pro-preview: Most advanced reasoning
DEFAULT_GEMINI_MODEL = "gemini-3-flash-preview"
ALL_GEMINI_MODELS = ["gemini-3-flash-preview", "gemini-3-pro-preview"]


def make_agnostic_llm_request(
    messages: list,
    response_schema: BaseModel,
    preferred_vendor: Optional[Literal["openai", "anthropic", "deepseek", "gemini"]] = None,
    model: Optional[str] = None,
) -> BaseModel:
    """
    Make an LLM request with automatic fallback across vendors.

    This function will attempt to use the preferred vendor first, then fall back
    to other vendors if the request fails.

    Args:
        messages: List of message dicts with 'role' and 'content' keys
        response_schema: Pydantic model class for structured output
        preferred_vendor: Optional preferred LLM vendor
        model: Optional specific model to use

    Returns:
        Parsed response matching the response_schema
    """
    response = None

    # ----- GEMINI handler -----
    if preferred_vendor == "gemini":
        if model and model not in ALL_GEMINI_MODELS:
            raise ValidationError(f"Invalid model: {model} for Gemini")
        if not model:
            model = DEFAULT_GEMINI_MODEL
        response = make_pydantic_gemini_request(messages, response_schema, model)
        # return if no error
        if not isinstance(response, LLMAPIResponseError):
            return response

    # ----- OPENAI handler -----
    if preferred_vendor == "openai":
        if model and model not in ALL_OPENAI_MODELS:
            raise ValidationError(f"Invalid model: {model} for OpenAI")
        if not model:
            model = DEFAULT_OPENAI_MODEL
        response = make_pydantic_openai_request(messages, response_schema, model)
        # return if no error
        if not isinstance(response, LLMAPIResponseError):
            return response

    # ----- DeepSeek handler -----
    if preferred_vendor == "deepseek":
        if model and model not in ALL_DEEPSEEK_MODELS:
            raise ValidationError(f"Invalid model: {model} for DeepSeek")
        if not model:
            model = DEFAULT_DEEPSEEK_MODEL
        response = make_pydantic_deepseek_request(messages, response_schema, model)
        # return if no error
        if not isinstance(response, LLMAPIResponseError):
            return response

    # ----- ANTHROPIC handler -----
    if preferred_vendor == "anthropic":
        if model and model not in ALL_ANTHROPIC_MODELS:
            raise ValidationError(f"Invalid model: {model} for Anthropic")
        if not model:
            model = DEFAULT_ANTHROPIC_MODEL
        response = make_pydantic_anthropic_request(messages, response_schema, model)
        # return if no error
        if not isinstance(response, LLMAPIResponseError):
            return response

    # ----- No preferred vendor -----
    # Default order is Gemini --> OpenAI --> Anthropic --> DeepSeek
    response = make_pydantic_gemini_request(messages, response_schema, model=DEFAULT_GEMINI_MODEL)
    if not isinstance(response, LLMAPIResponseError):
        return response

    response = make_pydantic_openai_request(messages, response_schema, model=DEFAULT_OPENAI_MODEL)
    if not isinstance(response, LLMAPIResponseError):
        return response

    response = make_pydantic_anthropic_request(messages, response_schema, model=DEFAULT_ANTHROPIC_MODEL)
    if not isinstance(response, LLMAPIResponseError):
        return response

    response = make_pydantic_deepseek_request(messages, response_schema, model=DEFAULT_DEEPSEEK_MODEL)
    if not isinstance(response, LLMAPIResponseError):
        return response

    raise LLMConfigurationError("All fallback LLM APIs failed")


def convert_text_to_model(raw_text: str, response_schema: type[BaseModel]) -> BaseModel:
    """
    Convert raw text to a Pydantic model, with fallback to LLM conversion.

    Args:
        raw_text: Raw text to convert
        response_schema: Target Pydantic model class

    Returns:
        Parsed Pydantic model instance
    """
    # First check if we can directly convert the text to JSON and it fits in the model
    try:
        return response_schema.model_validate(json.loads(raw_text))
    except Exception:
        pass
    # attempt to do the same with a leading "{" in the text
    try:
        return response_schema.model_validate(json.loads("{" + raw_text))
    except Exception:
        pass

    # We can then attempt to make openai API request to convert the text to the specific model
    messages = [
        {
            "role": "system",
            "content": (
                "You are a helpful assistant that converts raw text to a JSON object that perfectly matches the schema"
                " of the response and does not cause any JSON parsing errors. You will respond with only the JSON"
                " object and nothing else. Do not respond with an empty string or an empty object."
            ),
        },
        {"role": "user", "content": f"Raw text: {raw_text}\n\nSchema: {response_schema.model_json_schema()}"},
    ]
    response = make_pydantic_openai_request(messages, response_schema, model=DEFAULT_OPENAI_MODEL)
    if not isinstance(response, LLMAPIResponseError):
        return response

    # Raise Pydantic parsing error
    raise ValueError("Unable to convert raw text response to JSON model")


def make_pydantic_deepseek_request(messages: list, response_schema: type[BaseModel], model: str) -> BaseModel:
    """Make a structured request to DeepSeek API."""
    # Check if client is configured
    if deepseek_client is None:
        return LLMAPIResponseError(error="DeepSeek API key not configured")

    # Create a deep copy of messages to avoid mutating the original
    messages = copy.deepcopy(messages)

    # add to the system prompt
    messages[0]["content"] += (
        "\n\nIt is absolutely critical under all circumstances that you respond with ONLY the following format. Your"
        " response MUST ONLY BE a valid JSON object that matches the schema exactly:"
        f" {response_schema.model_json_schema()}"
    )

    # Prefill the assistant response with a bracket to ensure skipping of preamble and increase chances of valid JSON
    messages.append({"role": "assistant", "content": "{", "prefix": True})

    # get the response
    logger.info(f"Started make json deepseek request ({model}): {messages}")
    try:
        response = deepseek_client.chat.completions.create(
            model=model,
            messages=messages,
        )
        raw_text = response.choices[0].message.content
        logger.info(f"DeepSeek response: {raw_text}")
        return convert_text_to_model(raw_text, response_schema)
    except Exception as e:
        logger.exception(f"Error with DeepSeek request: {traceback.format_exc()}")
        return LLMAPIResponseError(error=str(e))


def make_pydantic_anthropic_request(messages: list, response_schema: type[BaseModel], model: str) -> BaseModel:
    """Make a structured request to Anthropic API."""
    # Check if client is configured
    if anthropic_client is None:
        return LLMAPIResponseError(error="Anthropic API key not configured")

    # Create a copy of messages to avoid mutating the original
    messages = copy.deepcopy(messages)

    # extract the system prompt from the messages
    system_message = messages.pop(0)
    if system_message.get("role") != "system":
        raise ValidationError("System message is required for Anthropic requests")
    system_prompt = system_message.get("content")

    # Add to the end of the system prompt the required JSON schema
    system_prompt += (
        "\n\nIt is absolutely critical under all circumstances that you respond with ONLY the following format. Your"
        " response MUST ONLY BE a valid JSON object that matches the schema exactly:"
        f" {response_schema.model_json_schema()}"
    )
    # Prefill the assistant response with a bracket to ensure skipping of preamble and increase chances of valid JSON
    messages.append({"role": "assistant", "content": "{"})

    logger.info(f"Started make json anthropic request ({model}): {messages}")
    try:
        response = anthropic_client.messages.create(
            model=model,
            system=system_prompt,
            messages=messages,
            temperature=0.01,
            max_tokens=4096,
        )
        raw_text = response.content[0].text
        logger.info(f"Anthropic response: {raw_text}")
        return convert_text_to_model(raw_text, response_schema)

    except Exception as e:
        logger.exception(f"Error with Anthropic request: {traceback.format_exc()}")
        return LLMAPIResponseError(error=str(e))


def make_pydantic_gemini_request(messages: list, response_schema: type[BaseModel], model: str) -> BaseModel:
    """Make a structured request to Gemini API."""
    # Check if client is configured
    if gemini_client is None:
        return LLMAPIResponseError(error="Gemini API key not configured")

    # extract the system prompt from the messages
    first_message = messages[0]
    if first_message.get("role") != "system":
        return LLMAPIResponseError(error=f"System message missing for Gemini. Messages: {messages}")
    system_prompt = first_message.get("content")

    logger.info(f"Started make json gemini request ({model}): {messages}")
    try:
        # max retries of 3 for incorrect response format (or no response)
        max_retries = 3

        for attempt in range(max_retries):
            response = gemini_client.models.generate_content(
                model=model,
                contents=str(messages[1:]),
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    response_schema=response_schema,
                ),
            )
            logger.info(f"Gemini response: {response.text}")
            parsed = response.parsed

            # if no response, retry (unless on last attempt)
            if not parsed and attempt < max_retries - 1:
                continue

            if not isinstance(parsed, response_schema):
                return LLMAPIResponseError(
                    error=f"Gemini response not in correct format. Expected: {response_schema}, Got: {parsed}",
                    raw_request=str(messages),
                    raw_response=str(response.text),
                )

            return parsed

    except Exception as e:
        logger.exception(f"Error with Gemini request: {traceback.format_exc()}")
        return LLMAPIResponseError(error=str(e))


def make_pydantic_openai_request(
    messages: list, response_schema: type[BaseModel], model: str, retry_count: int = 0, temp: float = 0.01
) -> BaseModel:
    """Make a structured request to OpenAI API with retry logic."""
    # Check if client is configured
    if openai_client is None:
        return LLMAPIResponseError(error="OpenAI API key not configured")

    def _obtain_raw_response(response: Exception) -> str:
        if hasattr(response, "response"):
            return response
        if hasattr(response, "__cause__") and hasattr(response.__cause__, "response"):
            return response.__cause__.response
        if hasattr(response, "args") and len(response.args):
            return " | ".join(response.args)
        return f"Unable to parse response: {response} ({type(response)})"

    # Helper function to make a request with a timeout
    def _make_request_with_timeout() -> ParsedChatCompletion:
        response = None
        timeout_occured = False
        request_thread = None

        # Check if model is a reasoning model (o-series) or newer model that doesn't support temperature
        is_reasoning_model = any(x in model for x in ["o1", "o3", "o4"])
        is_no_temp_model = is_reasoning_model or any(x in model for x in ["gpt-5-nano", "gpt-5-mini"])

        # Set timeout based on model type
        timeout_seconds = 300.0 if is_reasoning_model else 45.0

        def _request():
            nonlocal response
            if is_reasoning_model:
                response = openai_client.beta.chat.completions.parse(
                    model=model,
                    response_format=response_schema,
                    messages=messages,
                    seed=0,
                    max_completion_tokens=16384,
                    reasoning_effort="high",
                )
            elif is_no_temp_model:
                response = openai_client.beta.chat.completions.parse(
                    model=model,
                    response_format=response_schema,
                    messages=messages,
                    seed=0,
                    max_completion_tokens=16384,
                )
            else:
                response = openai_client.beta.chat.completions.parse(
                    model=model,
                    response_format=response_schema,
                    temperature=temp,
                    messages=messages,
                    seed=0,
                    max_completion_tokens=16384,
                )

        def _timeout():
            nonlocal timeout_occured
            timeout_occured = True

        # Create and start request thread
        request_thread = threading.Thread(target=_request, name="openai_request")
        request_thread.daemon = True  # Make thread daemon so it terminates with main thread
        request_thread.start()

        # Create and start timeout thread
        timeout = threading.Timer(timeout_seconds, _timeout)
        timeout.start()

        # Wait for either the request to complete or timeout
        request_thread.join(timeout_seconds)
        timeout.cancel()

        if timeout_occured or response is None:
            raise TimeoutError(f"OpenAI request timed out after {timeout_seconds} seconds")

        return response

    logger.info(f"Started make json openai request ({model}): {messages}")

    try:
        start_time = time.time()
        response = _make_request_with_timeout()
        end_time = time.time()
        elapsed_time = end_time - start_time
        logger.info(f"OpenAI response: {response.choices[0].message.content}")
        logger.info(f"Request completed in {elapsed_time:.2f} seconds")
        return response.choices[0].message.parsed

    except Exception as e:
        if not isinstance(e, (LengthFinishReasonError, TimeoutError)):
            raise e

        # Check if we've exceeded max retries (reasoning models get fewer retries)
        is_reasoning = any(x in model for x in ["o1", "o3", "o4"])
        max_retries = 2 if is_reasoning else 10

        if retry_count >= max_retries:
            logger.exception(f"Max retries ({max_retries}) exceeded for OpenAI request: {traceback.format_exc()}")
            return LLMAPIResponseError(
                error=f"Max retries ({max_retries}) exceeded for OpenAI request: {str(e)}",
                raw_request=str(messages),
                raw_response=_obtain_raw_response(e),
            )

        # Modify the system prompt to tell model to not send infinite response
        if retry_count == 0 and messages[0].get("role") == "system":
            messages[0]["content"] += (
                "\n\nDo not repeat the same characters infinitely in your response. If you sense you are repeating the"
                " same character over and over again then stop immediately."
            )

        # Recursively retry with increased temperature and retry count
        return make_pydantic_openai_request(
            messages=messages,
            response_schema=response_schema,
            model=model,
            retry_count=retry_count + 1,
            temp=temp + 0.1,
        )


async def make_async_openai_request(
    id: str, messages: list, response_schema: BaseModel, model: Optional[str] = None
) -> Tuple[str, BaseModel]:
    """Make an async request to OpenAI API."""
    # Check if client is configured
    if async_openai_client is None:
        return (id, LLMAPIResponseError(error="OpenAI API key not configured"))

    try:
        if not model:
            model = DEFAULT_OPENAI_MODEL

        # Check if model supports temperature parameter
        supports_temperature = not any(x in model for x in ["o1", "o3", "o4", "gpt-5-nano", "gpt-5-mini"])

        if supports_temperature:
            response = await async_openai_client.beta.chat.completions.parse(
                model=model,
                response_format=response_schema,
                temperature=0.01,
                messages=messages,
                seed=0,
                max_completion_tokens=16384,
            )
        else:
            response = await async_openai_client.beta.chat.completions.parse(
                model=model,
                response_format=response_schema,
                messages=messages,
                seed=0,
                max_completion_tokens=16384,
            )
        logger.info(f"Response: {response.choices[0].message.parsed}")
        return (id, response.choices[0].message.parsed)
    except Exception as e:
        logger.exception(f"Error with OpenAI request: {traceback.format_exc()}")
        return (id, LLMAPIResponseError(error=str(e)))


# ============================================================================
# ASYNC WRAPPER FUNCTIONS
# These wrap the synchronous LLM functions to run in a thread pool,
# preventing them from blocking the async event loop.
# ============================================================================


async def make_agnostic_llm_request_async(
    messages: list,
    response_schema: BaseModel,
    preferred_vendor: Optional[Literal["openai", "anthropic", "deepseek", "gemini"]] = None,
    model: Optional[str] = None,
) -> BaseModel:
    """
    Async version of make_agnostic_llm_request.

    Runs the synchronous LLM request in a thread pool to prevent
    blocking the async event loop.

    Args:
        messages: List of message dicts with 'role' and 'content' keys
        response_schema: Pydantic model class for structured output
        preferred_vendor: Optional preferred LLM vendor
        model: Optional specific model to use

    Returns:
        Parsed response matching the response_schema
    """
    return await asyncio.to_thread(
        make_agnostic_llm_request,
        messages,
        response_schema,
        preferred_vendor,
        model,
    )


async def make_pydantic_openai_request_async(
    messages: list, response_schema: type[BaseModel], model: str, retry_count: int = 0, temp: float = 0.01
) -> BaseModel:
    """Async version of make_pydantic_openai_request."""
    return await asyncio.to_thread(
        make_pydantic_openai_request,
        messages,
        response_schema,
        model,
        retry_count,
        temp,
    )


async def make_pydantic_gemini_request_async(messages: list, response_schema: type[BaseModel], model: str) -> BaseModel:
    """Async version of make_pydantic_gemini_request."""
    return await asyncio.to_thread(
        make_pydantic_gemini_request,
        messages,
        response_schema,
        model,
    )


async def make_pydantic_anthropic_request_async(
    messages: list, response_schema: type[BaseModel], model: str
) -> BaseModel:
    """Async version of make_pydantic_anthropic_request."""
    return await asyncio.to_thread(
        make_pydantic_anthropic_request,
        messages,
        response_schema,
        model,
    )


async def make_pydantic_deepseek_request_async(
    messages: list, response_schema: type[BaseModel], model: str
) -> BaseModel:
    """Async version of make_pydantic_deepseek_request."""
    return await asyncio.to_thread(
        make_pydantic_deepseek_request,
        messages,
        response_schema,
        model,
    )
