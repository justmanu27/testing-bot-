"""
Core utilities module - Re-exports for backward compatibility.

This module re-exports all functions and classes from the following focused modules:
- llm.py: LLM API calls (OpenAI, Anthropic, DeepSeek, Gemini)
- html_parser.py: HTML parsing functions
- permissions.py: Permission checking functions
- helpers.py: General utilities

For new code, prefer importing directly from the specific modules.
"""

# Re-export from llm module
from src.core.llm import (
    # API Clients
    openai_client,
    async_openai_client,
    anthropic_client,
    deepseek_client,
    gemini_client,
    # Model constants
    DEFAULT_OPENAI_MODEL,
    ALL_OPENAI_MODELS,
    DEFAULT_ANTHROPIC_MODEL,
    ALL_ANTHROPIC_MODELS,
    DEFAULT_DEEPSEEK_MODEL,
    ALL_DEEPSEEK_MODELS,
    DEFAULT_GEMINI_MODEL,
    ALL_GEMINI_MODELS,
    # LLM functions (sync)
    make_agnostic_llm_request,
    convert_text_to_model,
    make_pydantic_deepseek_request,
    make_pydantic_anthropic_request,
    make_pydantic_gemini_request,
    make_pydantic_openai_request,
    make_async_openai_request,
    # LLM functions (async - non-blocking)
    make_agnostic_llm_request_async,
    make_pydantic_openai_request_async,
    make_pydantic_gemini_request_async,
    make_pydantic_anthropic_request_async,
    make_pydantic_deepseek_request_async,
)

# Re-export from html_parser module
from src.core.html_parser import (
    get_expected_questions_from_replay_json,
    parse_conversation_dict_from_html,
    parse_conversation_dict_from_html_async,
    restructure_conversation_json,
)

# Re-export from permissions module
from src.core.permissions import (
    has_editor_permissions,
    has_viewer_permissions,
    has_admin_permissions,
)

# Re-export from helpers module
from src.core.helpers import (
    # Constants
    DEFAULT_ITERATION_COUNT,
    DEFAULT_VARIANT_COUNT,
    DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT,
    DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS,
    # Functions (sync)
    ensure_test_name_unique,
    get_evaluation_framework,
    generate_evaluation_framework,
    set_feedback_framework_snippet,
    get_all_screenshot_urls,
    clean_up_replay_json,
    generate_replay_json_from_test_template,
    generate_tests_from_preset,
    generate_chat_replay_json_from_prompts,
    get_ideal_variant,
    get_num_questions_asked,
    bubble_up_status,
    generate_default_success_criteria,
    generate_csv,
    send_alert,
    calculate_performance_buckets,
    calculate_boxplot_points,
    update_db_model_with_request,
    detect_language,
    clean_replayed_elapsed_seconds_separated,
    ensure_valid_language,
    # Functions (async - non-blocking)
    generate_evaluation_framework_async,
    generate_default_success_criteria_async,
    detect_language_async,
    ensure_valid_language_async,
    generate_tests_from_preset_async,
    generate_replay_json_from_test_template_async,
)

# Define __all__ for explicit exports
__all__ = [
    # LLM clients
    "openai_client",
    "async_openai_client",
    "anthropic_client",
    "deepseek_client",
    "gemini_client",
    # Model constants
    "DEFAULT_OPENAI_MODEL",
    "ALL_OPENAI_MODELS",
    "DEFAULT_ANTHROPIC_MODEL",
    "ALL_ANTHROPIC_MODELS",
    "DEFAULT_DEEPSEEK_MODEL",
    "ALL_DEEPSEEK_MODELS",
    "DEFAULT_GEMINI_MODEL",
    "ALL_GEMINI_MODELS",
    # LLM functions (sync)
    "make_agnostic_llm_request",
    "convert_text_to_model",
    "make_pydantic_deepseek_request",
    "make_pydantic_anthropic_request",
    "make_pydantic_gemini_request",
    "make_pydantic_openai_request",
    "make_async_openai_request",
    # LLM functions (async - non-blocking)
    "make_agnostic_llm_request_async",
    "make_pydantic_openai_request_async",
    "make_pydantic_gemini_request_async",
    "make_pydantic_anthropic_request_async",
    "make_pydantic_deepseek_request_async",
    # HTML parsing
    "get_expected_questions_from_replay_json",
    "parse_conversation_dict_from_html",
    "parse_conversation_dict_from_html_async",
    "restructure_conversation_json",
    # Permissions
    "has_editor_permissions",
    "has_viewer_permissions",
    "has_admin_permissions",
    # Helpers - Constants
    "DEFAULT_ITERATION_COUNT",
    "DEFAULT_VARIANT_COUNT",
    "DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT",
    "DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS",
    # Helpers - Functions (sync)
    "ensure_test_name_unique",
    "get_evaluation_framework",
    "generate_evaluation_framework",
    "set_feedback_framework_snippet",
    "get_all_screenshot_urls",
    "clean_up_replay_json",
    "generate_replay_json_from_test_template",
    "generate_tests_from_preset",
    "generate_chat_replay_json_from_prompts",
    "get_ideal_variant",
    "get_num_questions_asked",
    "bubble_up_status",
    "generate_default_success_criteria",
    "generate_csv",
    "send_alert",
    "calculate_performance_buckets",
    "calculate_boxplot_points",
    "update_db_model_with_request",
    "detect_language",
    "clean_replayed_elapsed_seconds_separated",
    "ensure_valid_language",
    # Helpers - Functions (async - non-blocking)
    "generate_evaluation_framework_async",
    "generate_default_success_criteria_async",
    "detect_language_async",
    "ensure_valid_language_async",
    "generate_tests_from_preset_async",
    "generate_replay_json_from_test_template_async",
]
