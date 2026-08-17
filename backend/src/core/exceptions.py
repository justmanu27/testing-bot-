"""
Custom exceptions for the backend application.

This module defines specific exception types to replace generic Exception usage,
providing better error handling, debugging, and API responses.
"""


class LLMConfigurationError(Exception):
    """
    Raised when there's an issue with LLM API configuration or availability.
    
    Examples:
        - API key not configured
        - All fallback LLM providers failed
        - Invalid model specified for a vendor
    """
    pass


class ValidationError(Exception):
    """
    Raised when input validation fails.
    
    Examples:
        - Invalid model name for a specific LLM vendor
        - Missing required parameters
        - Invalid data format
    """
    pass


class BusinessLogicError(Exception):
    """
    Raised when a business rule or logic constraint is violated.
    
    Examples:
        - Generated prompt count doesn't match expected count
        - No prompt template found for a preset
        - Variant count mismatch
    """
    pass
