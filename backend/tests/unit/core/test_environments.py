"""
Unit tests for src/core/environments.py

This module tests environment CRUD operations, suspend/resume,
auth replay encryption/decryption, and status management.
"""
import pytest
from datetime import datetime, timezone
from unittest.mock import patch, MagicMock

from src.core import environments
from src.models.api_schema import (
    AuthReplayRequest,
    AuthReplayResponse,
    EnvironmentCreateRequest,
    EnvironmentReadResponse,
    EnvironmentStatusReadResponse,
    EnvironmentUpdateRequest,
    InvalidPermissionsResponse,
    ListEnvironmentReadResponse,
    NotFoundResponse,
    SuccessResponse,
)
from src.models.db_schema import Bot, Environment
from src.models.enums import EnvironmentStatusEnum, InteractionTypeEnum


# ============================================================================
# Tests for create_environment
# ============================================================================

class TestCreateEnvironment:
    """Tests for create_environment function."""

    def test_create_environment_success(self, db_session, sample_bot, actor):
        """Test creating an environment successfully."""
        request = EnvironmentCreateRequest(
            name="Test Environment",
            url="https://example.com/chat",
            bot_id=sample_bot.id,
        )

        result = environments.create_environment(request, actor, db_session=db_session)

        assert isinstance(result, EnvironmentReadResponse)
        assert result.name == "Test Environment"
        assert result.url == "https://example.com/chat"
        assert result.status == EnvironmentStatusEnum.ACTIVE

    def test_create_environment_defaults_to_chat(self, db_session, sample_bot, actor):
        """Test that environment defaults to CHAT interaction type."""
        request = EnvironmentCreateRequest(
            name="Default Type Env",
            url="https://example.com",
            bot_id=sample_bot.id,
        )

        result = environments.create_environment(request, actor, db_session=db_session)

        assert result.interaction_type == InteractionTypeEnum.CHAT

    def test_create_environment_with_interaction_type(self, db_session, sample_bot, actor):
        """Test creating environment with specific interaction type."""
        request = EnvironmentCreateRequest(
            name="Phone Environment",
            url="https://example.com/phone",
            bot_id=sample_bot.id,
            interaction_type=InteractionTypeEnum.PHONE,
        )

        result = environments.create_environment(request, actor, db_session=db_session)

        assert result.interaction_type == InteractionTypeEnum.PHONE


# ============================================================================
# Tests for get_environment_by_id
# ============================================================================

class TestGetEnvironmentById:
    """Tests for get_environment_by_id function."""

    def test_get_environment_success(self, db_session, sample_environment, actor):
        """Test getting an environment by ID."""
        result = environments.get_environment_by_id(
            sample_environment.id, actor, db_session=db_session
        )

        assert isinstance(result, EnvironmentReadResponse)
        assert result.id == sample_environment.id

    def test_get_environment_not_found(self, db_session, actor):
        """Test getting non-existent environment."""
        result = environments.get_environment_by_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_get_environment_sets_default_status(self, db_session, sample_bot, actor):
        """Test that environment status defaults to ACTIVE."""
        env = Environment(
            name="No Status Env",
            url="https://example.com",
            bot_id=sample_bot.id,
            interaction_type=InteractionTypeEnum.CHAT,
            status=None,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(env)
        db_session.commit()
        db_session.refresh(env)

        result = environments.get_environment_by_id(env.id, actor, db_session=db_session)

        assert result.status == EnvironmentStatusEnum.ACTIVE


# ============================================================================
# Tests for update_environment_by_id
# ============================================================================

class TestUpdateEnvironmentById:
    """Tests for update_environment_by_id function."""

    def test_update_environment_name(self, db_session, sample_environment, actor):
        """Test updating environment name."""
        request = EnvironmentUpdateRequest(name="Updated Environment")

        result = environments.update_environment_by_id(
            request, sample_environment.id, actor, db_session=db_session
        )

        assert isinstance(result, EnvironmentReadResponse)
        assert result.name == "Updated Environment"

    def test_update_environment_url(self, db_session, sample_environment, actor):
        """Test updating environment URL."""
        request = EnvironmentUpdateRequest(url="https://new-url.com/chat")

        result = environments.update_environment_by_id(
            request, sample_environment.id, actor, db_session=db_session
        )

        assert result.url == "https://new-url.com/chat"

    def test_update_environment_not_found(self, db_session, actor):
        """Test updating non-existent environment."""
        request = EnvironmentUpdateRequest(name="New Name")

        result = environments.update_environment_by_id(
            request, "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for delete_environment_by_id
# ============================================================================

class TestDeleteEnvironmentById:
    """Tests for delete_environment_by_id function."""

    @patch("src.core.environments.remove_environment_status")
    def test_delete_environment_success(self, mock_remove, db_session, sample_environment, actor):
        """Test deleting an environment."""
        env_id = sample_environment.id
        result = environments.delete_environment_by_id(env_id, actor, db_session=db_session)

        assert isinstance(result, SuccessResponse)
        mock_remove.assert_called_once()

    def test_delete_environment_not_found(self, db_session, actor):
        """Test deleting non-existent environment."""
        result = environments.delete_environment_by_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for get_environments_by_bot_id
# ============================================================================

class TestGetEnvironmentsByBotId:
    """Tests for get_environments_by_bot_id function."""

    def test_get_environments_success(self, db_session, sample_bot, sample_environment, actor):
        """Test getting environments by bot ID."""
        result = environments.get_environments_by_bot_id(
            sample_bot.id, actor, 10, 1, db_session=db_session
        )

        assert isinstance(result, ListEnvironmentReadResponse)
        assert len(result.data) >= 1

    def test_get_environments_not_found(self, db_session, actor):
        """Test getting environments for non-existent bot."""
        result = environments.get_environments_by_bot_id(
            "non_existent_id", actor, 10, 1, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_get_environments_pagination(self, db_session, sample_bot, actor):
        """Test environments pagination."""
        # Create multiple environments
        for i in range(5):
            env = Environment(
                name=f"Environment {i}",
                url=f"https://example{i}.com",
                bot_id=sample_bot.id,
                interaction_type=InteractionTypeEnum.CHAT,
                created_by="test_user",
                last_updated_by="test_user",
            )
            db_session.add(env)
        db_session.commit()

        result = environments.get_environments_by_bot_id(
            sample_bot.id, actor, 2, 1, db_session=db_session
        )

        assert len(result.data) == 2


# ============================================================================
# Tests for suspend_environment_by_id
# ============================================================================

class TestSuspendEnvironmentById:
    """Tests for suspend_environment_by_id function."""

    @patch("src.core.environments.sync_environment_status")
    def test_suspend_environment_success(self, mock_sync, db_session, sample_environment, actor):
        """Test suspending an environment."""
        result = environments.suspend_environment_by_id(
            sample_environment.id, actor, db_session=db_session
        )

        assert isinstance(result, EnvironmentReadResponse)
        assert result.status == EnvironmentStatusEnum.SUSPENDED
        mock_sync.assert_called_once()

    def test_suspend_environment_not_found(self, db_session, actor):
        """Test suspending non-existent environment."""
        result = environments.suspend_environment_by_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for resume_environment_by_id
# ============================================================================

class TestResumeEnvironmentById:
    """Tests for resume_environment_by_id function."""

    @patch("src.core.environments.sync_environment_status")
    def test_resume_environment_success(self, mock_sync, db_session, sample_environment, actor):
        """Test resuming an environment."""
        # First suspend
        sample_environment.status = EnvironmentStatusEnum.SUSPENDED
        db_session.commit()

        result = environments.resume_environment_by_id(
            sample_environment.id, actor, db_session=db_session
        )

        assert isinstance(result, EnvironmentReadResponse)
        assert result.status == EnvironmentStatusEnum.ACTIVE
        mock_sync.assert_called_once()

    def test_resume_environment_not_found(self, db_session, actor):
        """Test resuming non-existent environment."""
        result = environments.resume_environment_by_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for get_environment_status_by_id
# ============================================================================

class TestGetEnvironmentStatusById:
    """Tests for get_environment_status_by_id function."""

    def test_get_status_success(self, db_session, sample_environment, actor):
        """Test getting environment status."""
        result = environments.get_environment_status_by_id(
            sample_environment.id, actor, db_session=db_session
        )

        assert isinstance(result, EnvironmentStatusReadResponse)

    def test_get_status_not_found(self, db_session, actor):
        """Test getting status for non-existent environment."""
        result = environments.get_environment_status_by_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for auth replay encryption/decryption
# ============================================================================

class TestAuthReplayEncryption:
    """Tests for auth replay encryption and decryption functions."""

    @patch("src.core.environments.settings")
    def test_encrypt_decrypt_roundtrip(self, mock_settings):
        """Test that encryption/decryption is reversible."""
        import base64
        import os
        # Generate a valid AES key
        key = base64.b64encode(os.urandom(32)).decode('utf-8')
        mock_settings.encryption_key = key

        original_json = {"events": [{"type": "click", "x": 100}]}

        encrypted = environments.encrypt_auth_json(original_json)
        decrypted = environments.decrypt_auth_json(encrypted)

        assert decrypted == original_json

    @patch("src.core.environments.settings")
    def test_encryption_produces_different_output(self, mock_settings):
        """Test that encryption produces unique output each time."""
        import base64
        import os
        key = base64.b64encode(os.urandom(32)).decode('utf-8')
        mock_settings.encryption_key = key

        original_json = {"test": "data"}

        encrypted1 = environments.encrypt_auth_json(original_json)
        encrypted2 = environments.encrypt_auth_json(original_json)

        # Different IVs should produce different encrypted output
        assert encrypted1 != encrypted2


# ============================================================================
# Tests for create_auth_replay
# ============================================================================

class TestCreateAuthReplay:
    """Tests for create_auth_replay function."""

    @patch("src.core.environments.encrypt_auth_json")
    @patch("src.core.environments.clean_up_replay_json")
    def test_create_auth_replay_success(self, mock_clean, mock_encrypt, db_session, sample_environment, actor):
        """Test creating auth replay."""
        mock_clean.return_value = {"events": []}
        mock_encrypt.return_value = "encrypted_data"

        request = AuthReplayRequest(
            auth_replay_json={"events": [{"type": "click"}]}
        )

        result = environments.create_auth_replay(
            request, sample_environment.id, actor, db_session=db_session
        )

        assert result.status_code == 200
        mock_encrypt.assert_called_once()

    def test_create_auth_replay_not_found(self, db_session, actor):
        """Test creating auth replay for non-existent environment."""
        request = AuthReplayRequest(
            auth_replay_json={"events": []}
        )

        result = environments.create_auth_replay(
            request, "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for get_auth_replay
# ============================================================================

class TestGetAuthReplay:
    """Tests for get_auth_replay function."""

    @patch("src.core.environments.encrypt_auth_json")
    @patch("src.core.environments.clean_up_replay_json")
    @patch("src.core.environments.decrypt_auth_json")
    def test_get_auth_replay_success(self, mock_decrypt, mock_clean, mock_encrypt, db_session, sample_environment, actor):
        """Test getting auth replay."""
        sample_environment.auth_replay_data = "encrypted_data"
        db_session.commit()

        mock_decrypt.return_value = {"events": [{"type": "click"}]}
        mock_clean.return_value = {"events": [{"type": "click"}]}
        mock_encrypt.return_value = "re_encrypted_data"

        result = environments.get_auth_replay(
            sample_environment.id, actor, db_session=db_session
        )

        assert isinstance(result, AuthReplayResponse)
        mock_decrypt.assert_called_once()

    def test_get_auth_replay_not_found(self, db_session, actor):
        """Test getting auth replay for non-existent environment."""
        result = environments.get_auth_replay(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_get_auth_replay_no_data(self, db_session, sample_environment, actor):
        """Test getting auth replay when none exists."""
        sample_environment.auth_replay_data = None
        db_session.commit()

        result = environments.get_auth_replay(
            sample_environment.id, actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for update_auth_replay
# ============================================================================

class TestUpdateAuthReplay:
    """Tests for update_auth_replay function."""

    @patch("src.core.environments.encrypt_auth_json")
    def test_update_auth_replay_success(self, mock_encrypt, db_session, sample_environment, actor):
        """Test updating auth replay."""
        mock_encrypt.return_value = "new_encrypted_data"

        request = AuthReplayRequest(
            auth_replay_json={"events": [{"type": "updated"}]}
        )

        result = environments.update_auth_replay(
            request, sample_environment.id, actor, db_session=db_session
        )

        assert result.status_code == 200
        mock_encrypt.assert_called_once()

    def test_update_auth_replay_not_found(self, db_session, actor):
        """Test updating auth replay for non-existent environment."""
        request = AuthReplayRequest(
            auth_replay_json={"events": []}
        )

        result = environments.update_auth_replay(
            request, "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for status sync functions
# ============================================================================

class TestEnvironmentStatusSync:
    """Tests for environment status sync functions."""

    @patch("src.core.environments.redis_set_environment_status")
    def test_sync_environment_status(self, mock_redis, sample_environment):
        """Test syncing environment status to Redis."""
        environments.sync_environment_status(sample_environment)

        mock_redis.assert_called_once_with(
            sample_environment.id,
            sample_environment.status
        )

    @patch("src.core.environments.redis_delete_environment_status")
    def test_remove_environment_status(self, mock_redis, sample_environment):
        """Test removing environment status from Redis."""
        environments.remove_environment_status(sample_environment)

        mock_redis.assert_called_once_with(sample_environment.id)

    @patch("src.core.environments.redis_set_environment_status")
    def test_sync_handles_redis_error(self, mock_redis, sample_environment):
        """Test that Redis errors are handled gracefully."""
        mock_redis.side_effect = Exception("Redis error")

        # Should not raise
        environments.sync_environment_status(sample_environment)

    @patch("src.core.environments.redis_delete_environment_status")
    def test_remove_handles_redis_error(self, mock_redis, sample_environment):
        """Test that Redis delete errors are handled gracefully."""
        mock_redis.side_effect = Exception("Redis error")

        # Should not raise
        environments.remove_environment_status(sample_environment)
