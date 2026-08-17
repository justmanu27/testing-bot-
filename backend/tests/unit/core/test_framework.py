"""
Unit tests for src/core/framework.py

This module tests framework feedback CRUD, evaluation framework generation,
and re-evaluation functionality.
"""
import pytest
from unittest.mock import patch, MagicMock

from src.core import framework
from src.models.api_schema import (
    EvaluationFrameworkReadResponse,
    FrameworkFeedbackCreateRequest,
    FrameworkFeedbackReadResponse,
    FrameworkFeedbackUpdateRequest,
    InvalidPermissionsResponse,
    ListEvaluationFrameworkReadResponse,
    ListFrameworkFeedbackReadResponse,
    NotFoundResponse,
    SuccessResponse,
)
from src.models.db_schema import (
    Evaluation,
    EvaluationFramework,
    FrameworkFeedback,
    Suite,
    SuiteRun,
    Test,
    TestRun,
    Variant,
    VariantRun,
)
from src.models.enums import ReEvaluateOptionEnum, RunStatusEnum, SuiteStatusEnum
from src.models.llm_evals import EvaluationFrameworkSteps, EvaluationFrameworkStep


# ============================================================================
# Fixtures for Framework Tests
# ============================================================================

@pytest.fixture
def sample_framework(db_session, sample_suite):
    """Create a sample evaluation framework."""
    framework_obj = EvaluationFramework(
        suite_id=sample_suite.id,
        active=True,
        content="Test framework description",
        steps=[
            {"step_name": "Step 1", "instructions": "Check response quality"},
            {"step_name": "Step 2", "instructions": "Check accuracy"},
        ],
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(framework_obj)
    db_session.commit()
    db_session.refresh(framework_obj)
    return framework_obj


@pytest.fixture
def sample_feedback(db_session, sample_suite):
    """Create a sample framework feedback."""
    feedback = FrameworkFeedback(
        suite_id=sample_suite.id,
        user_comment="The evaluation should be more lenient.",
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(feedback)
    db_session.commit()
    db_session.refresh(feedback)
    return feedback


# ============================================================================
# Tests for get_framework_feedback_by_suite_id
# ============================================================================

class TestGetFrameworkFeedbackBySuiteId:
    """Tests for get_framework_feedback_by_suite_id function."""

    def test_get_feedback_success(self, db_session, sample_suite, sample_feedback, actor):
        """Test getting feedback by suite ID."""
        result = framework.get_framework_feedback_by_suite_id(
            sample_suite.id, actor, db_session=db_session
        )

        assert isinstance(result, ListFrameworkFeedbackReadResponse)
        assert len(result.data) >= 1

    def test_get_feedback_not_found(self, db_session, actor):
        """Test getting feedback for non-existent suite."""
        result = framework.get_framework_feedback_by_suite_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_get_feedback_empty(self, db_session, sample_suite, actor):
        """Test getting feedback when none exists."""
        # Delete any existing feedback
        from sqlmodel import select
        feedbacks = db_session.exec(
            select(FrameworkFeedback).where(FrameworkFeedback.suite_id == sample_suite.id)
        ).all()
        for fb in feedbacks:
            db_session.delete(fb)
        db_session.commit()

        result = framework.get_framework_feedback_by_suite_id(
            sample_suite.id, actor, db_session=db_session
        )

        assert isinstance(result, ListFrameworkFeedbackReadResponse)
        assert len(result.data) == 0


# ============================================================================
# Tests for get_framework_history_by_suite_id
# ============================================================================

class TestGetFrameworkHistoryBySuiteId:
    """Tests for get_framework_history_by_suite_id function."""

    def test_get_history_success(self, db_session, sample_suite, sample_framework, actor):
        """Test getting framework history by suite ID."""
        result = framework.get_framework_history_by_suite_id(
            sample_suite.id, actor, db_session=db_session
        )

        assert isinstance(result, ListEvaluationFrameworkReadResponse)
        assert len(result.data) >= 1

    def test_get_history_not_found(self, db_session, actor):
        """Test getting history for non-existent suite."""
        result = framework.get_framework_history_by_suite_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for update_framework_feedback
# ============================================================================

class TestUpdateFrameworkFeedback:
    """Tests for update_framework_feedback function."""

    def test_update_feedback_success(self, db_session, sample_suite, sample_feedback, actor):
        """Test updating feedback."""
        request = FrameworkFeedbackUpdateRequest(user_comment="Updated comment")

        result = framework.update_framework_feedback(
            request, sample_suite.id, sample_feedback.id, actor, db_session=db_session
        )

        assert isinstance(result, FrameworkFeedbackReadResponse)
        assert result.user_comment == "Updated comment"

    def test_update_feedback_suite_not_found(self, db_session, actor):
        """Test updating feedback for non-existent suite."""
        request = FrameworkFeedbackUpdateRequest(user_comment="Updated")

        result = framework.update_framework_feedback(
            request, "non_existent_id", "feedback_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_update_feedback_feedback_not_found(self, db_session, sample_suite, actor):
        """Test updating non-existent feedback."""
        request = FrameworkFeedbackUpdateRequest(user_comment="Updated")

        result = framework.update_framework_feedback(
            request, sample_suite.id, "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for delete_framework_feedback
# ============================================================================

class TestDeleteFrameworkFeedback:
    """Tests for delete_framework_feedback function."""

    def test_delete_feedback_success(self, db_session, sample_suite, sample_feedback, actor):
        """Test deleting feedback."""
        result = framework.delete_framework_feedback(
            sample_suite.id, sample_feedback.id, actor, db_session=db_session
        )

        assert isinstance(result, SuccessResponse)

    def test_delete_feedback_suite_not_found(self, db_session, actor):
        """Test deleting feedback for non-existent suite."""
        result = framework.delete_framework_feedback(
            "non_existent_id", "feedback_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_delete_feedback_feedback_not_found(self, db_session, sample_suite, actor):
        """Test deleting non-existent feedback."""
        result = framework.delete_framework_feedback(
            sample_suite.id, "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for get_evaluation_framework_by_suite_id
# ============================================================================

class TestGetEvaluationFrameworkBySuiteId:
    """Tests for get_evaluation_framework_by_suite_id function."""

    def test_get_framework_success(self, db_session, sample_suite, sample_framework, actor):
        """Test getting framework by suite ID."""
        result = framework.get_evaluation_framework_by_suite_id(
            sample_suite.id, actor, db_session=db_session
        )

        assert isinstance(result, EvaluationFrameworkReadResponse)
        assert result.id == sample_framework.id

    def test_get_framework_not_found(self, db_session, actor):
        """Test getting framework for non-existent suite."""
        result = framework.get_evaluation_framework_by_suite_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    @patch("src.core.framework.get_evaluation_framework")
    def test_get_framework_generates_if_none(self, mock_get, db_session, sample_suite, actor):
        """Test that framework is generated if none exists."""
        mock_framework = MagicMock()
        mock_framework.id = "generated_id"
        mock_get.return_value = mock_framework

        # Delete existing frameworks
        from sqlmodel import select
        frameworks = db_session.exec(
            select(EvaluationFramework).where(EvaluationFramework.suite_id == sample_suite.id)
        ).all()
        for f in frameworks:
            db_session.delete(f)
        db_session.commit()

        result = framework.get_evaluation_framework_by_suite_id(
            sample_suite.id, actor, db_session=db_session
        )

        mock_get.assert_called_once()


# ============================================================================
# Tests for regenerate_evaluation_framework
# ============================================================================

class TestRegenerateEvaluationFramework:
    """Tests for regenerate_evaluation_framework function."""

    @patch("src.core.framework.set_feedback_framework_snippet")
    @patch("src.core.framework.generate_evaluation_framework")
    @patch("src.core.framework.get_evaluation_framework")
    def test_regenerate_success(self, mock_get, mock_generate, mock_snippet, db_session, sample_suite, sample_framework, actor):
        """Test regenerating framework."""
        mock_get.return_value = sample_framework
        mock_generate.return_value = EvaluationFrameworkSteps(
            description="Regenerated framework",
            steps=[EvaluationFrameworkStep(step_name="New Step", instructions="New instructions")]
        )

        result = framework.regenerate_evaluation_framework(
            sample_suite.id, actor, db_session=db_session
        )

        assert isinstance(result, EvaluationFrameworkReadResponse)
        mock_generate.assert_called_once()

    def test_regenerate_not_found(self, db_session, actor):
        """Test regenerating for non-existent suite."""
        result = framework.regenerate_evaluation_framework(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for create_framework_feedback
# ============================================================================

class TestCreateFrameworkFeedback:
    """Tests for create_framework_feedback function."""

    def test_create_feedback_basic(self, db_session, sample_suite, actor):
        """Test creating basic feedback."""
        request = FrameworkFeedbackCreateRequest(
            user_comment="This evaluation was incorrect."
        )

        result = framework.create_framework_feedback(
            request, sample_suite.id, actor, db_session=db_session
        )

        assert isinstance(result, FrameworkFeedbackReadResponse)
        assert result.user_comment == "This evaluation was incorrect."

    def test_create_feedback_not_found(self, db_session, actor):
        """Test creating feedback for non-existent suite."""
        request = FrameworkFeedbackCreateRequest(
            user_comment="Test"
        )

        result = framework.create_framework_feedback(
            request, "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    @patch("src.core.framework.re_evaluate_general")
    @patch("src.core.framework.set_feedback_framework_snippet")
    @patch("src.core.framework.generate_evaluation_framework")
    @patch("src.core.framework.get_evaluation_framework")
    def test_create_feedback_with_evaluation(self, mock_get_fw, mock_generate, mock_snippet, mock_re_eval, db_session, sample_suite, sample_framework, sample_test, sample_variant, actor):
        """Test creating feedback linked to evaluation."""
        # Create test hierarchy
        suite_run = SuiteRun(
            suite_id=sample_suite.id,
            environment_id=sample_suite.bot.environments[0].id if sample_suite.bot.environments else None,
            status=RunStatusEnum.PASS,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        # This test requires environment to exist
        from src.models.db_schema import Environment
        env = Environment(
            name="Test Env",
            url="https://test.com",
            bot_id=sample_suite.bot_id,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(env)
        db_session.commit()
        
        suite_run.environment_id = env.id
        db_session.add(suite_run)
        db_session.commit()

        test_run = TestRun(
            suite_run_id=suite_run.id,
            test_id=sample_test.id,
            environment_id=env.id,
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
            status_info="Failed evaluation",
            html_blob="",
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(evaluation)
        db_session.commit()

        mock_get_fw.return_value = sample_framework
        mock_generate.return_value = EvaluationFrameworkSteps(
            description="New framework",
            steps=[EvaluationFrameworkStep(step_name="Step", instructions="Inst")]
        )

        request = FrameworkFeedbackCreateRequest(
            user_comment="This should have passed.",
            evaluation_id=evaluation.id,
            re_evaluate_option=ReEvaluateOptionEnum.SINGLE,
        )

        result = framework.create_framework_feedback(
            request, sample_suite.id, actor, db_session=db_session
        )

        assert isinstance(result, FrameworkFeedbackReadResponse)


# ============================================================================
# Tests for set_status_for_re_evaluation
# ============================================================================

class TestSetStatusForReEvaluation:
    """Tests for set_status_for_re_evaluation function."""

    def test_sets_status_for_matching_evaluations(self, db_session, sample_test, sample_variant):
        """Test that matching evaluations are marked for re-evaluation."""
        # Create test run hierarchy
        from src.models.db_schema import Environment
        env = Environment(
            name="Test Env",
            url="https://test.com",
            bot_id=sample_test.suite.bot_id,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(env)
        db_session.commit()

        test_run = TestRun(
            test_id=sample_test.id,
            environment_id=env.id,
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
            html_blob="",
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(evaluation)
        db_session.commit()

        result = framework.set_status_for_re_evaluation(test_run, RunStatusEnum.FAIL)

        assert len(result) == 1
        assert result[0].status == RunStatusEnum.EVALUATING

    def test_skips_non_matching_evaluations(self, db_session, sample_test, sample_variant):
        """Test that non-matching evaluations are skipped."""
        from src.models.db_schema import Environment
        env = Environment(
            name="Test Env 2",
            url="https://test2.com",
            bot_id=sample_test.suite.bot_id,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(env)
        db_session.commit()

        test_run = TestRun(
            test_id=sample_test.id,
            environment_id=env.id,
            status=RunStatusEnum.PASS,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(test_run)
        db_session.commit()

        variant_run = VariantRun(
            test_run_id=test_run.id,
            variant_id=sample_variant.id,
            status=RunStatusEnum.PASS,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(variant_run)
        db_session.commit()

        evaluation = Evaluation(
            variant_run_id=variant_run.id,
            status=RunStatusEnum.PASS,
            html_blob="",
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(evaluation)
        db_session.commit()

        result = framework.set_status_for_re_evaluation(test_run, RunStatusEnum.FAIL)

        assert len(result) == 0  # No failures to re-evaluate
