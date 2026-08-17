"""
Unit tests for src/core/baselines.py

This module tests baseline CRUD operations and conversation parsing.
"""
import pytest
from unittest.mock import patch, MagicMock

from src.core import baselines
from src.models.api_schema import (
    BaselineCreateRequest,
    BaselineReadResponse,
    BaselineUpdateRequest,
    InvalidPermissionsResponse,
    ListBaselineReadResponse,
    NotFoundResponse,
    SuccessResponse,
)
from src.models.db_schema import (
    Baseline,
    Bot,
    Environment,
    Evaluation,
    Test,
    TestRun,
    Variant,
    VariantRun,
)
from src.models.enums import InteractionTypeEnum, RunStatusEnum
from src.models.llm_evals import ParseResponse, HTMLParseGuide


# ============================================================================
# Tests for create_baseline
# ============================================================================

class TestCreateBaseline:
    """Tests for create_baseline function."""

    def test_create_baseline_test_not_found(self, db_session, actor):
        """Test creating baseline for non-existent test."""
        request = BaselineCreateRequest(
            test_id="non_existent_id",
            html_blob="<div>Test</div>",
        )

        result = baselines.create_baseline(request, actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)

    @patch("src.core.baselines.bubble_up_status")
    def test_create_baseline_from_evaluation(self, mock_bubble, db_session, sample_test, sample_variant, sample_environment, actor):
        """Test creating baseline from existing evaluation."""
        # Create evaluation
        test_run = TestRun(
            test_id=sample_test.id,
            environment_id=sample_environment.id,
            status=RunStatusEnum.FAIL,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(test_run)
        db_session.commit()

        variant_run = VariantRun(
            test_run_id=test_run.id,
            variant_id=sample_variant.id,
            status=RunStatusEnum.FAIL,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(variant_run)
        db_session.commit()

        evaluation = Evaluation(
            variant_run_id=variant_run.id,
            status=RunStatusEnum.FAIL,
            html_blob="<div>Bot response</div>",
            conversation_json={"messages": [{"role": "bot", "content": "Hello"}]},
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(evaluation)
        db_session.commit()

        request = BaselineCreateRequest(
            test_id=sample_test.id,
            name="From Evaluation",
            evaluation_id=evaluation.id,
        )

        result = baselines.create_baseline(request, actor, db_session=db_session)

        assert isinstance(result, BaselineReadResponse)
        assert result.name == "From Evaluation"
        mock_bubble.assert_called_once()

    @patch("src.core.baselines.restructure_conversation_json")
    @patch("src.core.baselines.parse_conversation_dict_from_html")
    def test_create_baseline_from_html(self, mock_parse, mock_restructure, db_session, sample_test, sample_bot, actor):
        """Test creating baseline from HTML blob."""
        # Create environment for the bot
        env = Environment(
            name="Test Env",
            url="https://test.com",
            bot_id=sample_bot.id,
            interaction_type=InteractionTypeEnum.CHAT,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(env)
        db_session.commit()

        mock_parse.return_value = ParseResponse(
            conversation=[],
            html_guide=HTMLParseGuide(
                bot_message_selector=".bot",
                user_message_selector=".user",
            ),
            cleaned_html="<div>Cleaned</div>",
        )
        
        mock_conversation = MagicMock()
        mock_conversation.model_dump.return_value = {"messages": []}
        mock_restructure.return_value = mock_conversation

        request = BaselineCreateRequest(
            test_id=sample_test.id,
            name="From HTML",
            html_blob="<div>Test HTML</div>",
            replay_json={"events": [{"type": "keyup", "content": "Hello"}]},
        )

        result = baselines.create_baseline(request, actor, db_session=db_session)

        assert isinstance(result, BaselineReadResponse)

    def test_create_baseline_auto_names_first(self, db_session, sample_test, sample_variant, sample_environment, actor):
        """Test that first baseline is named 'Original Baseline'."""
        # Delete existing baselines
        for b in sample_test.baselines:
            db_session.delete(b)
        db_session.commit()

        # Create evaluation
        test_run = TestRun(
            test_id=sample_test.id,
            environment_id=sample_environment.id,
            status=RunStatusEnum.FAIL,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(test_run)
        db_session.commit()

        variant_run = VariantRun(
            test_run_id=test_run.id,
            variant_id=sample_variant.id,
            status=RunStatusEnum.FAIL,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(variant_run)
        db_session.commit()

        evaluation = Evaluation(
            variant_run_id=variant_run.id,
            status=RunStatusEnum.FAIL,
            html_blob="<div>Test</div>",
            conversation_json={"messages": []},
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(evaluation)
        db_session.commit()

        request = BaselineCreateRequest(
            test_id=sample_test.id,
            evaluation_id=evaluation.id,
        )

        with patch("src.core.baselines.bubble_up_status"):
            result = baselines.create_baseline(request, actor, db_session=db_session)

        assert result.name == "Original Baseline"


# ============================================================================
# Tests for get_baseline_by_id
# ============================================================================

class TestGetBaselineById:
    """Tests for get_baseline_by_id function."""

    def test_get_baseline_success(self, db_session, sample_baseline, actor):
        """Test getting baseline by ID."""
        result = baselines.get_baseline_by_id(
            sample_baseline.id, actor, db_session=db_session
        )

        assert isinstance(result, BaselineReadResponse)
        assert result.id == sample_baseline.id

    def test_get_baseline_not_found(self, db_session, actor):
        """Test getting non-existent baseline."""
        result = baselines.get_baseline_by_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for delete_baseline_by_id
# ============================================================================

class TestDeleteBaselineById:
    """Tests for delete_baseline_by_id function."""

    def test_delete_baseline_success(self, db_session, sample_baseline, actor):
        """Test deleting a baseline."""
        baseline_id = sample_baseline.id
        result = baselines.delete_baseline_by_id(baseline_id, actor, db_session=db_session)

        assert isinstance(result, SuccessResponse)

    def test_delete_baseline_not_found(self, db_session, actor):
        """Test deleting non-existent baseline."""
        result = baselines.delete_baseline_by_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for get_baselines_by_test_id
# ============================================================================

class TestGetBaselinesByTestId:
    """Tests for get_baselines_by_test_id function."""

    def test_get_baselines_success(self, db_session, sample_test, sample_baseline, actor):
        """Test getting baselines by test ID."""
        result = baselines.get_baselines_by_test_id(
            sample_test.id, actor, 10, 1, db_session=db_session
        )

        assert isinstance(result, ListBaselineReadResponse)
        assert len(result.data) >= 1

    def test_get_baselines_not_found(self, db_session, actor):
        """Test getting baselines for non-existent test."""
        result = baselines.get_baselines_by_test_id(
            "non_existent_id", actor, 10, 1, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_get_baselines_pagination(self, db_session, sample_test, actor):
        """Test baselines pagination."""
        # Create multiple baselines
        for i in range(5):
            b = Baseline(
                name=f"Baseline {i}",
                test_id=sample_test.id,
                html_blob=f"<div>Test {i}</div>",
                conversation_json={"messages": []},
                created_by="test_user",
                last_updated_by="test_user",
            )
            db_session.add(b)
        db_session.commit()

        result = baselines.get_baselines_by_test_id(
            sample_test.id, actor, 2, 1, db_session=db_session
        )

        assert len(result.data) == 2


# ============================================================================
# Tests for update_baseline_by_id
# ============================================================================

class TestUpdateBaselineById:
    """Tests for update_baseline_by_id function."""

    def test_update_baseline_name(self, db_session, sample_baseline, actor):
        """Test updating baseline name."""
        request = BaselineUpdateRequest(name="Updated Baseline")

        result = baselines.update_baseline_by_id(
            sample_baseline.id, request, actor, db_session=db_session
        )

        assert isinstance(result, BaselineReadResponse)
        assert result.name == "Updated Baseline"

    def test_update_baseline_not_found(self, db_session, actor):
        """Test updating non-existent baseline."""
        request = BaselineUpdateRequest(name="Updated")

        result = baselines.update_baseline_by_id(
            "non_existent_id", request, actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_update_baseline_conversation(self, db_session, sample_baseline, actor):
        """Test updating baseline conversation."""
        new_conversation = {
            "messages": [
                {"role": "user", "content": "Updated question"},
                {"role": "bot", "content": "Updated response"},
            ]
        }
        request = BaselineUpdateRequest(conversation_json=new_conversation)

        result = baselines.update_baseline_by_id(
            sample_baseline.id, request, actor, db_session=db_session
        )

        assert result.conversation_json == new_conversation
