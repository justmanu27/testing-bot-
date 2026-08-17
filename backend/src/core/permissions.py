"""
Permission checking module.

This module provides permission checking functions for access control.
In single-tenant mode, all permissions are granted by default.
"""

from typing import List

from src.models.db_schema import Bot


def has_editor_permissions(actor: dict, bot: Bot) -> bool:
    """
    Check if actor has editor permissions for a bot.

    Single-tenant mode: Always returns True.

    Args:
        actor: The actor (user) requesting access
        bot: The bot being accessed

    Returns:
        True in single-tenant mode
    """
    return True


def has_viewer_permissions(actor: dict, bot: Bot) -> bool:
    """
    Check if actor has viewer permissions for a bot.

    Single-tenant mode: Always returns True.

    Args:
        actor: The actor (user) requesting access
        bot: The bot being accessed

    Returns:
        True in single-tenant mode
    """
    return True


def has_admin_permissions(actor: dict, bot: Bot) -> bool:
    """
    Check if actor has admin permissions for a bot.

    Single-tenant mode: Always returns True.

    Args:
        actor: The actor (user) requesting access
        bot: The bot being accessed

    Returns:
        True in single-tenant mode
    """
    return True
