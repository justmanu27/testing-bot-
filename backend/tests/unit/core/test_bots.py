"""
Unit tests for src/core/bots.py
"""
import pytest
from unittest.mock import patch, MagicMock

from src.core import bots
from src.models.api_schema import (
    BotCreateRequest,
    BotUpdateRequest,
    BotReadResponse,
    NotFoundResponse,
    ListBotReadResponse,
)
from src.models.db_schema import Bot
from src.models.enums import InteractionTypeEnum


class TestCreateBot:
    """Tests for create_bot function."""

    def test_create_bot_basic(self, db_session, actor):
        """Test creating a basic bot."""
        request = BotCreateRequest(
            name="Test Bot",
            description="A test bot",
            interaction_type=InteractionTypeEnum.CHAT,
        )

        result = bots.create_bot(request, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        assert result.name == "Test Bot"
        assert result.description == "A test bot"
        assert result.interaction_type == InteractionTypeEnum.CHAT

    def test_create_bot_defaults_to_chat(self, db_session, actor):
        """Test that bot defaults to CHAT interaction type."""
        request = BotCreateRequest(
            name="Default Bot",
        )

        result = bots.create_bot(request, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        assert result.interaction_type == InteractionTypeEnum.CHAT

    def test_create_bot_with_placeholder_children(self, db_session, actor):
        """Test creating a bot with placeholder children (suite and environment)."""
        request = BotCreateRequest(
            name="Bot With Children",
            generate_placeholder_children=True,
            designation="https://example.com",
        )

        result = bots.create_bot(request, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        # Verify that the bot was created
        bot = db_session.get(Bot, result.id)
        assert bot is not None
        # Check that suite was created
        assert len(bot.suites) == 1
        assert bot.suites[0].name == "Suite 1"
        # Check that environment was created
        assert len(bot.environments) == 1
        assert bot.environments[0].name == "Default Environment"
        assert bot.environments[0].url == "https://example.com"


class TestGetBotById:
    """Tests for get_bot_by_id function."""

    def test_get_bot_by_id_success(self, db_session, sample_bot, actor):
        """Test getting a bot by ID."""
        result = bots.get_bot_by_id(sample_bot.id, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        assert result.id == sample_bot.id
        assert result.name == sample_bot.name

    def test_get_bot_by_id_not_found(self, db_session, actor):
        """Test getting a non-existent bot."""
        result = bots.get_bot_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestUpdateBotById:
    """Tests for update_bot_by_id function."""

    def test_update_bot_name(self, db_session, sample_bot, actor):
        """Test updating a bot's name."""
        request = BotUpdateRequest(name="Updated Bot Name")

        result = bots.update_bot_by_id(request, sample_bot.id, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        assert result.name == "Updated Bot Name"

    def test_update_bot_description(self, db_session, sample_bot, actor):
        """Test updating a bot's description."""
        request = BotUpdateRequest(description="Updated description")

        result = bots.update_bot_by_id(request, sample_bot.id, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        assert result.description == "Updated description"

    def test_update_bot_not_found(self, db_session, actor):
        """Test updating a non-existent bot."""
        request = BotUpdateRequest(name="New Name")

        result = bots.update_bot_by_id(request, "non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestDeleteBotById:
    """Tests for delete_bot_by_id function."""

    def test_delete_bot_success(self, db_session, sample_bot, actor):
        """Test deleting a bot."""
        result = bots.delete_bot_by_id(sample_bot.id, actor, db_session=db_session)

        assert result == {"status": "OK"}
        # Verify bot is deleted
        deleted_bot = db_session.get(Bot, sample_bot.id)
        assert deleted_bot is None

    def test_delete_bot_not_found(self, db_session, actor):
        """Test deleting a non-existent bot."""
        result = bots.delete_bot_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestGetBotsByUserId:
    """Tests for get_bots_by_user_id function."""

    def test_get_bots_by_user_id(self, db_session, sample_bot, actor):
        """Test getting bots by user ID (returns all in single-tenant mode)."""
        result = bots.get_bots_by_user_id("any_user_id", actor, 100, 1, db_session=db_session)

        assert isinstance(result, ListBotReadResponse)
        assert len(result.data) >= 1

    def test_get_bots_by_user_id_pagination(self, db_session, actor):
        """Test pagination for getting bots."""
        # Create multiple bots
        for i in range(5):
            request = BotCreateRequest(name=f"Bot {i}")
            bots.create_bot(request, actor, db_session=db_session)

        result = bots.get_bots_by_user_id("user_id", actor, 2, 1, db_session=db_session)

        assert isinstance(result, ListBotReadResponse)
        assert len(result.data) == 2
        assert result.pagination.total_items >= 5


class TestGetBotsByOrganizationId:
    """Tests for get_bots_by_organization_id function."""

    def test_get_bots_by_organization_id(self, db_session, sample_bot, actor):
        """Test getting bots by organization ID (returns all in single-tenant mode)."""
        result = bots.get_bots_by_organization_id("any_org_id", actor, 100, 1, db_session=db_session)

        assert isinstance(result, ListBotReadResponse)
        assert len(result.data) >= 1


class TestSuspendResumeBot:
    """Tests for suspend_bot_by_id and resume_bot_by_id functions."""

    def test_suspend_bot(self, db_session, full_test_hierarchy, actor):
        """Test suspending a bot's environments."""
        bot_id = full_test_hierarchy["bot"].id

        result = bots.suspend_bot_by_id(bot_id, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        # Verify environments are suspended
        from src.models.enums import EnvironmentStatusEnum
        db_session.refresh(full_test_hierarchy["environment"])
        assert full_test_hierarchy["environment"].status == EnvironmentStatusEnum.SUSPENDED

    def test_resume_bot(self, db_session, full_test_hierarchy, actor):
        """Test resuming a bot's environments."""
        bot_id = full_test_hierarchy["bot"].id
        # First suspend
        bots.suspend_bot_by_id(bot_id, actor, db_session=db_session)

        result = bots.resume_bot_by_id(bot_id, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        # Verify environments are active
        from src.models.enums import EnvironmentStatusEnum
        db_session.refresh(full_test_hierarchy["environment"])
        assert full_test_hierarchy["environment"].status == EnvironmentStatusEnum.ACTIVE

    def test_suspend_bot_not_found(self, db_session, actor):
        """Test suspending a non-existent bot."""
        result = bots.suspend_bot_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestIsGenerationEligible:
    """Tests for is_generation_eligible function."""

    def test_generation_eligible_no_ideal_variant(self, db_session, sample_bot, actor):
        """Test generation eligibility with no ideal variant."""
        result = bots.is_generation_eligible(sample_bot.id, actor, db_session=db_session)

        assert result.eligible == False

    def test_generation_eligible_not_found(self, db_session, actor):
        """Test generation eligibility for non-existent bot."""
        result = bots.is_generation_eligible("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestTransferBot:
    """Tests for transfer_bot function."""

    def test_transfer_bot_success(self, db_session, sample_bot, actor):
        """Test transferring a bot (no-op in single-tenant mode)."""
        from src.models.api_schema import BotTransferRequest
        request = BotTransferRequest(id=sample_bot.id, organization_id="new_org")

        result = bots.transfer_bot(request, actor, db_session=db_session)

        assert isinstance(result, BotReadResponse)
        assert result.id == sample_bot.id

    def test_transfer_bot_not_found(self, db_session, actor):
        """Test transferring a non-existent bot."""
        from src.models.api_schema import BotTransferRequest
        request = BotTransferRequest(id="non_existent_id", organization_id="new_org")

        result = bots.transfer_bot(request, actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestGetTransferBots:
    """Tests for get_transfer_bots function."""

    def test_get_transfer_bots(self, db_session, sample_bot, actor):
        """Test getting transfer bots list."""
        result = bots.get_transfer_bots(actor, db_session=db_session)

        assert "personal" in result
        assert "organization" in result
        assert len(result["personal"]) >= 1
        assert result["organization"] == []
