#!/usr/bin/env python
"""
Quick script to test all LLM integrations with real API calls.
Run from the backend directory: python scripts/test_llm_integrations.py
"""

import sys
from pathlib import Path

# Add the backend directory to the path
backend_dir = Path(__file__).parent.parent
sys.path.insert(0, str(backend_dir))

from pydantic import BaseModel

from src.core.llm import (
    make_pydantic_openai_request,
    make_pydantic_anthropic_request,
    make_pydantic_gemini_request,
    make_pydantic_deepseek_request,
    openai_client,
    anthropic_client,
    gemini_client,
    deepseek_client,
    DEFAULT_OPENAI_MODEL,
    DEFAULT_ANTHROPIC_MODEL,
    DEFAULT_GEMINI_MODEL,
    DEFAULT_DEEPSEEK_MODEL,
    ALL_OPENAI_MODELS,
    ALL_ANTHROPIC_MODELS,
    ALL_GEMINI_MODELS,
    ALL_DEEPSEEK_MODELS,
)
from src.models.base import LLMAPIResponseError


class HelloWorldResponse(BaseModel):
    """Simple response schema for testing."""

    greeting: str
    number: int


def test_provider(name: str, client, request_func, model: str, all_models: list) -> bool:
    """Test a single LLM provider."""
    print(f"\n{'='*60}")
    print(f"Testing {name}")
    print(f"{'='*60}")

    # Check if client is configured
    if client is None:
        print(f"  [SKIP] {name} API key not configured")
        return None

    print(f"  Client: Configured [OK]")
    print(f"  Default model: {model}")
    print(f"  Available models: {', '.join(all_models)}")

    messages = [
        {
            "role": "system",
            "content": "You are a helpful assistant. Respond with a greeting and a random number between 1 and 100.",
        },
        {"role": "user", "content": "Say hello!"},
    ]

    print(f"  Making request to {model}...")

    try:
        result = request_func(messages, HelloWorldResponse, model)

        if isinstance(result, LLMAPIResponseError):
            print(f"  [FAIL] API returned error: {result.error}")
            return False

        print(f"  [PASS] Response received!")
        print(f"    Greeting: {result.greeting}")
        print(f"    Number: {result.number}")
        return True

    except Exception as e:
        print(f"  [FAIL] Exception: {str(e)}")
        return False


def main():
    print("\n" + "=" * 60)
    print("LLM Integration Test - Hello World")
    print("=" * 60)

    results = {}

    # Test OpenAI
    results["OpenAI"] = test_provider(
        "OpenAI",
        openai_client,
        make_pydantic_openai_request,
        DEFAULT_OPENAI_MODEL,
        ALL_OPENAI_MODELS,
    )

    # Test Anthropic
    results["Anthropic"] = test_provider(
        "Anthropic",
        anthropic_client,
        make_pydantic_anthropic_request,
        DEFAULT_ANTHROPIC_MODEL,
        ALL_ANTHROPIC_MODELS,
    )

    # Test Gemini
    results["Gemini"] = test_provider(
        "Gemini",
        gemini_client,
        make_pydantic_gemini_request,
        DEFAULT_GEMINI_MODEL,
        ALL_GEMINI_MODELS,
    )

    # Test DeepSeek
    results["DeepSeek"] = test_provider(
        "DeepSeek",
        deepseek_client,
        make_pydantic_deepseek_request,
        DEFAULT_DEEPSEEK_MODEL,
        ALL_DEEPSEEK_MODELS,
    )

    # Summary
    print("\n" + "=" * 60)
    print("Summary")
    print("=" * 60)

    passed = 0
    failed = 0
    skipped = 0

    for provider, result in results.items():
        if result is None:
            status = "SKIPPED (not configured)"
            skipped += 1
        elif result:
            status = "PASSED"
            passed += 1
        else:
            status = "FAILED"
            failed += 1
        print(f"  {provider}: {status}")

    print(f"\nTotal: {passed} passed, {failed} failed, {skipped} skipped")

    if failed > 0:
        sys.exit(1)

    print("\nAll configured providers are working!")
    return 0


if __name__ == "__main__":
    main()
