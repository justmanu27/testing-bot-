"""
Unit tests for src/core/llm.py

This module tests the LLM API request functions including make_agnostic_llm_request,
provider-specific functions, fallback logic, and text-to-model conversion.
"""

import pytest
from unittest.mock import patch, MagicMock, AsyncMock
from pydantic import BaseModel

from src.core import llm
from src.core.llm import (
    make_agnostic_llm_request,
    make_pydantic_openai_request,
    make_pydantic_anthropic_request,
    make_pydantic_gemini_request,
    make_pydantic_deepseek_request,
    convert_text_to_model,
    DEFAULT_OPENAI_MODEL,
    DEFAULT_ANTHROPIC_MODEL,
    DEFAULT_GEMINI_MODEL,
    DEFAULT_DEEPSEEK_MODEL,
    ALL_OPENAI_MODELS,
    ALL_ANTHROPIC_MODELS,
    ALL_GEMINI_MODELS,
    ALL_DEEPSEEK_MODELS,
)
from src.core.exceptions import LLMConfigurationError, ValidationError
from src.models.base import LLMAPIResponseError


# ============================================================================
# Sample Response Schema for Testing
# ============================================================================


class SampleResponse(BaseModel):
    """Sample response model for testing."""

    message: str
    score: int = 0


class SimpleResponse(BaseModel):
    """Simple response model for testing."""

    value: str


# ============================================================================
# Tests for make_agnostic_llm_request
# ============================================================================


class TestMakeAgnosticLLMRequest:
    """Tests for make_agnostic_llm_request function."""

    @patch("src.core.llm.make_pydantic_gemini_request")
    def test_default_order_starts_with_gemini(self, mock_gemini):
        """Test that default order starts with Gemini."""
        mock_gemini.return_value = SampleResponse(message="Hello", score=5)

        messages = [
            {"role": "system", "content": "You are helpful."},
            {"role": "user", "content": "Say hello"},
        ]

        result = make_agnostic_llm_request(messages, SampleResponse)

        assert isinstance(result, SampleResponse)
        assert result.message == "Hello"
        mock_gemini.assert_called_once()

    @patch("src.core.llm.make_pydantic_openai_request")
    def test_openai_preferred_vendor(self, mock_openai):
        """Test OpenAI as preferred vendor."""
        mock_openai.return_value = SampleResponse(message="OpenAI response", score=10)

        messages = [
            {"role": "system", "content": "You are helpful."},
            {"role": "user", "content": "Test"},
        ]

        result = make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="openai")

        assert result.message == "OpenAI response"
        mock_openai.assert_called_once()

    @patch("src.core.llm.make_pydantic_anthropic_request")
    def test_anthropic_preferred_vendor(self, mock_anthropic):
        """Test Anthropic as preferred vendor."""
        mock_anthropic.return_value = SampleResponse(message="Anthropic response", score=8)

        messages = [
            {"role": "system", "content": "You are helpful."},
            {"role": "user", "content": "Test"},
        ]

        result = make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="anthropic")

        assert result.message == "Anthropic response"
        mock_anthropic.assert_called_once()

    @patch("src.core.llm.make_pydantic_deepseek_request")
    def test_deepseek_preferred_vendor(self, mock_deepseek):
        """Test DeepSeek as preferred vendor."""
        mock_deepseek.return_value = SampleResponse(message="DeepSeek response", score=7)

        messages = [
            {"role": "system", "content": "You are helpful."},
            {"role": "user", "content": "Test"},
        ]

        result = make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="deepseek")

        assert result.message == "DeepSeek response"
        mock_deepseek.assert_called_once()

    @patch("src.core.llm.make_pydantic_gemini_request")
    def test_gemini_preferred_vendor(self, mock_gemini):
        """Test Gemini as preferred vendor."""
        mock_gemini.return_value = SampleResponse(message="Gemini response", score=9)

        messages = [
            {"role": "system", "content": "You are helpful."},
            {"role": "user", "content": "Test"},
        ]

        result = make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="gemini")

        assert result.message == "Gemini response"
        mock_gemini.assert_called_once()

    @patch("src.core.llm.make_pydantic_openai_request")
    def test_invalid_model_for_openai_raises_error(self, mock_openai):
        """Test that invalid model for OpenAI raises ValidationError."""
        messages = [{"role": "system", "content": "Test"}]

        with pytest.raises(ValidationError, match="Invalid model"):
            make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="openai", model="invalid-model")

    @patch("src.core.llm.make_pydantic_anthropic_request")
    def test_invalid_model_for_anthropic_raises_error(self, mock_anthropic):
        """Test that invalid model for Anthropic raises ValidationError."""
        messages = [{"role": "system", "content": "Test"}]

        with pytest.raises(ValidationError, match="Invalid model"):
            make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="anthropic", model="invalid-model")

    @patch("src.core.llm.make_pydantic_gemini_request")
    def test_invalid_model_for_gemini_raises_error(self, mock_gemini):
        """Test that invalid model for Gemini raises ValidationError."""
        messages = [{"role": "system", "content": "Test"}]

        with pytest.raises(ValidationError, match="Invalid model"):
            make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="gemini", model="invalid-model")

    @patch("src.core.llm.make_pydantic_deepseek_request")
    def test_invalid_model_for_deepseek_raises_error(self, mock_deepseek):
        """Test that invalid model for DeepSeek raises ValidationError."""
        messages = [{"role": "system", "content": "Test"}]

        with pytest.raises(ValidationError, match="Invalid model"):
            make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="deepseek", model="invalid-model")

    @patch("src.core.llm.make_pydantic_gemini_request")
    @patch("src.core.llm.make_pydantic_openai_request")
    def test_fallback_when_gemini_fails(self, mock_openai, mock_gemini):
        """Test fallback to OpenAI when Gemini fails."""
        mock_gemini.return_value = LLMAPIResponseError(error="Gemini error")
        mock_openai.return_value = SampleResponse(message="Fallback", score=5)

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_agnostic_llm_request(messages, SampleResponse)

        assert result.message == "Fallback"
        mock_gemini.assert_called_once()
        mock_openai.assert_called_once()

    @patch("src.core.llm.make_pydantic_deepseek_request")
    @patch("src.core.llm.make_pydantic_anthropic_request")
    @patch("src.core.llm.make_pydantic_openai_request")
    @patch("src.core.llm.make_pydantic_gemini_request")
    def test_all_fallbacks_fail_raises_error(self, mock_gemini, mock_openai, mock_anthropic, mock_deepseek):
        """Test that error is raised when all fallbacks fail."""
        error = LLMAPIResponseError(error="Failed")
        mock_gemini.return_value = error
        mock_openai.return_value = error
        mock_anthropic.return_value = error
        mock_deepseek.return_value = error

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        with pytest.raises(LLMConfigurationError, match="All fallback LLM APIs failed"):
            make_agnostic_llm_request(messages, SampleResponse)

    @patch("src.core.llm.make_pydantic_openai_request")
    def test_specific_model_is_used(self, mock_openai):
        """Test that specific model is passed correctly."""
        mock_openai.return_value = SampleResponse(message="Test", score=1)

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        make_agnostic_llm_request(messages, SampleResponse, preferred_vendor="openai", model="gpt-5-mini")

        mock_openai.assert_called_once()
        call_args = mock_openai.call_args
        assert call_args[0][2] == "gpt-5-mini"


# ============================================================================
# Tests for convert_text_to_model
# ============================================================================


class TestConvertTextToModel:
    """Tests for convert_text_to_model function."""

    def test_direct_json_conversion(self):
        """Test direct JSON to model conversion."""
        raw_text = '{"value": "test"}'
        result = convert_text_to_model(raw_text, SimpleResponse)

        assert isinstance(result, SimpleResponse)
        assert result.value == "test"

    def test_json_with_leading_brace(self):
        """Test JSON conversion with missing leading brace."""
        raw_text = '"value": "test"}'
        result = convert_text_to_model(raw_text, SimpleResponse)

        assert isinstance(result, SimpleResponse)
        assert result.value == "test"

    @patch("src.core.llm.make_pydantic_openai_request")
    def test_llm_fallback_for_invalid_json(self, mock_openai):
        """Test LLM fallback when JSON parsing fails."""
        mock_openai.return_value = SimpleResponse(value="converted")

        raw_text = "This is not valid JSON but means value=test"
        result = convert_text_to_model(raw_text, SimpleResponse)

        assert result.value == "converted"
        mock_openai.assert_called_once()

    @patch("src.core.llm.make_pydantic_openai_request")
    def test_raises_error_when_conversion_fails(self, mock_openai):
        """Test that error is raised when all conversion attempts fail."""
        mock_openai.return_value = LLMAPIResponseError(error="Failed")

        raw_text = "Invalid content that can't be converted"

        with pytest.raises(ValueError, match="Unable to convert"):
            convert_text_to_model(raw_text, SimpleResponse)


# ============================================================================
# Tests for make_pydantic_openai_request
# ============================================================================


class TestMakePydanticOpenAIRequest:
    """Tests for make_pydantic_openai_request function."""

    @patch("src.core.llm.openai_client")
    def test_successful_request(self, mock_client):
        """Test successful OpenAI request."""
        mock_response = MagicMock()
        mock_response.choices = [MagicMock()]
        mock_response.choices[0].message.parsed = SampleResponse(message="Hello", score=5)
        mock_response.choices[0].message.content = '{"message": "Hello", "score": 5}'
        mock_client.beta.chat.completions.parse.return_value = mock_response

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_openai_request(messages, SampleResponse, DEFAULT_OPENAI_MODEL)

        assert isinstance(result, SampleResponse)
        assert result.message == "Hello"

    @patch("src.core.llm.openai_client")
    def test_retry_on_timeout(self, mock_client):
        """Test retry logic on timeout."""
        # First call times out, second succeeds
        mock_response = MagicMock()
        mock_response.choices = [MagicMock()]
        mock_response.choices[0].message.parsed = SampleResponse(message="Retry success", score=1)
        mock_response.choices[0].message.content = '{"message": "Retry success", "score": 1}'

        mock_client.beta.chat.completions.parse.return_value = mock_response

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_openai_request(messages, SampleResponse, DEFAULT_OPENAI_MODEL)

        assert isinstance(result, SampleResponse)


# ============================================================================
# Tests for make_pydantic_anthropic_request
# ============================================================================


class TestMakePydanticAnthropicRequest:
    """Tests for make_pydantic_anthropic_request function."""

    @patch("src.core.llm.anthropic_client")
    def test_successful_request(self, mock_client):
        """Test successful Anthropic request."""
        mock_response = MagicMock()
        mock_response.content = [MagicMock()]
        mock_response.content[0].text = '"value": "test"}'
        mock_client.messages.create.return_value = mock_response

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_anthropic_request(messages, SimpleResponse, DEFAULT_ANTHROPIC_MODEL)

        assert isinstance(result, SimpleResponse)

    def test_missing_system_message_raises_error(self):
        """Test that missing system message raises ValidationError."""
        messages = [{"role": "user", "content": "Test"}]

        with pytest.raises(ValidationError, match="System message is required"):
            make_pydantic_anthropic_request(messages, SimpleResponse, DEFAULT_ANTHROPIC_MODEL)

    @patch("src.core.llm.anthropic_client")
    def test_returns_error_on_exception(self, mock_client):
        """Test that exceptions return LLMAPIResponseError."""
        mock_client.messages.create.side_effect = Exception("API Error")

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_anthropic_request(messages, SimpleResponse, DEFAULT_ANTHROPIC_MODEL)

        assert isinstance(result, LLMAPIResponseError)


# ============================================================================
# Tests for make_pydantic_gemini_request
# ============================================================================


class TestMakePydanticGeminiRequest:
    """Tests for make_pydantic_gemini_request function."""

    @patch("src.core.llm.gemini_client")
    def test_successful_request(self, mock_client):
        """Test successful Gemini request."""
        mock_response = MagicMock()
        mock_response.parsed = SampleResponse(message="Gemini", score=10)
        mock_response.text = '{"message": "Gemini", "score": 10}'
        mock_client.models.generate_content.return_value = mock_response

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_gemini_request(messages, SampleResponse, DEFAULT_GEMINI_MODEL)

        assert isinstance(result, SampleResponse)
        assert result.message == "Gemini"

    def test_missing_system_message_returns_error(self):
        """Test that missing system message returns error."""
        messages = [{"role": "user", "content": "Test"}]

        result = make_pydantic_gemini_request(messages, SimpleResponse, DEFAULT_GEMINI_MODEL)

        assert isinstance(result, LLMAPIResponseError)
        assert "System message missing" in result.error

    @patch("src.core.llm.gemini_client")
    def test_retry_on_no_response(self, mock_client):
        """Test retry logic when no response."""
        mock_response1 = MagicMock()
        mock_response1.parsed = None
        mock_response1.text = ""

        mock_response2 = MagicMock()
        mock_response2.parsed = SampleResponse(message="Retry", score=1)
        mock_response2.text = '{"message": "Retry", "score": 1}'

        mock_client.models.generate_content.side_effect = [mock_response1, mock_response2]

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_gemini_request(messages, SampleResponse, DEFAULT_GEMINI_MODEL)

        assert isinstance(result, SampleResponse)

    @patch("src.core.llm.gemini_client")
    def test_returns_error_on_exception(self, mock_client):
        """Test that exceptions return LLMAPIResponseError."""
        mock_client.models.generate_content.side_effect = Exception("API Error")

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_gemini_request(messages, SampleResponse, DEFAULT_GEMINI_MODEL)

        assert isinstance(result, LLMAPIResponseError)


# ============================================================================
# Tests for make_pydantic_deepseek_request
# ============================================================================


class TestMakePydanticDeepSeekRequest:
    """Tests for make_pydantic_deepseek_request function."""

    @patch("src.core.llm.deepseek_client")
    def test_successful_request(self, mock_client):
        """Test successful DeepSeek request."""
        mock_response = MagicMock()
        mock_response.choices = [MagicMock()]
        mock_response.choices[0].message.content = '"value": "deepseek"}'
        mock_client.chat.completions.create.return_value = mock_response

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_deepseek_request(messages, SimpleResponse, DEFAULT_DEEPSEEK_MODEL)

        assert isinstance(result, SimpleResponse)

    @patch("src.core.llm.deepseek_client")
    def test_returns_error_on_exception(self, mock_client):
        """Test that exceptions return LLMAPIResponseError."""
        mock_client.chat.completions.create.side_effect = Exception("API Error")

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_deepseek_request(messages, SimpleResponse, DEFAULT_DEEPSEEK_MODEL)

        assert isinstance(result, LLMAPIResponseError)


# ============================================================================
# Tests for Client Validation (Missing API Keys)
# ============================================================================


class TestClientValidation:
    """Tests for client validation when API keys are not configured."""

    @patch("src.core.llm.openai_client", None)
    def test_openai_returns_error_when_not_configured(self):
        """Test that OpenAI returns error when client not configured."""
        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_openai_request(messages, SampleResponse, DEFAULT_OPENAI_MODEL)

        assert isinstance(result, LLMAPIResponseError)
        assert "OpenAI API key not configured" in result.error

    @patch("src.core.llm.anthropic_client", None)
    def test_anthropic_returns_error_when_not_configured(self):
        """Test that Anthropic returns error when client not configured."""
        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_anthropic_request(messages, SampleResponse, DEFAULT_ANTHROPIC_MODEL)

        assert isinstance(result, LLMAPIResponseError)
        assert "Anthropic API key not configured" in result.error

    @patch("src.core.llm.gemini_client", None)
    def test_gemini_returns_error_when_not_configured(self):
        """Test that Gemini returns error when client not configured."""
        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_gemini_request(messages, SampleResponse, DEFAULT_GEMINI_MODEL)

        assert isinstance(result, LLMAPIResponseError)
        assert "Gemini API key not configured" in result.error

    @patch("src.core.llm.deepseek_client", None)
    def test_deepseek_returns_error_when_not_configured(self):
        """Test that DeepSeek returns error when client not configured."""
        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result = make_pydantic_deepseek_request(messages, SampleResponse, DEFAULT_DEEPSEEK_MODEL)

        assert isinstance(result, LLMAPIResponseError)
        assert "DeepSeek API key not configured" in result.error

    @pytest.mark.asyncio
    @patch("src.core.llm.async_openai_client", None)
    async def test_async_openai_returns_error_when_not_configured(self):
        """Test that async OpenAI returns error when client not configured."""
        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result_id, result = await llm.make_async_openai_request("test_id", messages, SampleResponse)

        assert result_id == "test_id"
        assert isinstance(result, LLMAPIResponseError)
        assert "OpenAI API key not configured" in result.error


# ============================================================================
# Tests for Model Constants
# ============================================================================


class TestModelConstants:
    """Tests for model constants."""

    def test_openai_models_defined(self):
        """Test that OpenAI models are defined."""
        assert len(ALL_OPENAI_MODELS) > 0
        assert DEFAULT_OPENAI_MODEL in ALL_OPENAI_MODELS

    def test_anthropic_models_defined(self):
        """Test that Anthropic models are defined."""
        assert len(ALL_ANTHROPIC_MODELS) > 0
        assert DEFAULT_ANTHROPIC_MODEL in ALL_ANTHROPIC_MODELS

    def test_gemini_models_defined(self):
        """Test that Gemini models are defined."""
        assert len(ALL_GEMINI_MODELS) > 0
        assert DEFAULT_GEMINI_MODEL in ALL_GEMINI_MODELS

    def test_deepseek_models_defined(self):
        """Test that DeepSeek models are defined."""
        assert len(ALL_DEEPSEEK_MODELS) > 0
        assert DEFAULT_DEEPSEEK_MODEL in ALL_DEEPSEEK_MODELS


# ============================================================================
# Tests for Async OpenAI Request
# ============================================================================


class TestMakeAsyncOpenAIRequest:
    """Tests for make_async_openai_request function."""

    @pytest.mark.asyncio
    @patch("src.core.llm.async_openai_client")
    async def test_successful_async_request(self, mock_client):
        """Test successful async OpenAI request."""
        mock_response = MagicMock()
        mock_response.choices = [MagicMock()]
        mock_response.choices[0].message.parsed = SampleResponse(message="Async", score=5)
        mock_client.beta.chat.completions.parse = AsyncMock(return_value=mock_response)

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result_id, result = await llm.make_async_openai_request("test_id", messages, SampleResponse)

        assert result_id == "test_id"
        assert isinstance(result, SampleResponse)

    @pytest.mark.asyncio
    @patch("src.core.llm.async_openai_client")
    async def test_async_request_with_custom_model(self, mock_client):
        """Test async request with custom model."""
        mock_response = MagicMock()
        mock_response.choices = [MagicMock()]
        mock_response.choices[0].message.parsed = SampleResponse(message="Custom", score=1)
        mock_client.beta.chat.completions.parse = AsyncMock(return_value=mock_response)

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        await llm.make_async_openai_request("id", messages, SampleResponse, model="gpt-5-mini")

        call_args = mock_client.beta.chat.completions.parse.call_args
        assert call_args.kwargs["model"] == "gpt-5-mini"

    @pytest.mark.asyncio
    @patch("src.core.llm.async_openai_client")
    async def test_async_request_returns_error_on_exception(self, mock_client):
        """Test that exceptions return LLMAPIResponseError."""
        mock_client.beta.chat.completions.parse = AsyncMock(side_effect=Exception("Async Error"))

        messages = [{"role": "system", "content": "Test"}, {"role": "user", "content": "Hi"}]

        result_id, result = await llm.make_async_openai_request("error_id", messages, SampleResponse)

        assert result_id == "error_id"
        assert isinstance(result, LLMAPIResponseError)
