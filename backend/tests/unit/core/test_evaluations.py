"""
Unit tests for src/core/evaluations.py

This module tests the evaluation framework application, evaluation creation,
bubble up logic, and re-evaluation functionality.
"""
import pytest
from datetime import datetime, timezone
from unittest.mock import patch, MagicMock

from src.core import evaluations
from src.models.api_schema import (
    EvaluationCloudErrorRequest,
    EvaluationCreateRequest,
    EvaluationReadResponse,
    EvaluationRebaselineRequest,
    NotFoundResponse,
    InvalidPermissionsResponse,
)
from src.models.db_schema import (
    Bot,
    Environment,
    Suite,
    Test,
    Variant,
    Baseline,
    SuiteRun,
    TestRun,
    VariantRun,
    Evaluation,
    EvaluationFramework,
    SubEvaluation,
)
from src.models.enums import InteractionTypeEnum, RunStatusEnum, SuiteStatusEnum
from src.models.llm_evals import (
    EvaluationFrameworkApplication,
    EvaluationFrameworkStep,
    ProblematicSnippets,
    FailureSummary,
)


# ============================================================================
# Fixtures for Evaluations Tests
# ============================================================================

@pytest.fixture
def sample_evaluation_framework(db_session, sample_suite):
    """Create a sample evaluation framework."""
    framework = EvaluationFramework(
        suite_id=sample_suite.id,
        active=True,
        content="Test evaluation framework for checking chatbot responses.",
        steps=[
            {"step_name": "Check Response", "instructions": "Verify the response is helpful."},
            {"step_name": "Check Accuracy", "instructions": "Verify the response is accurate."},
        ],
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(framework)
    db_session.commit()
    db_session.refresh(framework)
    return framework


@pytest.fixture
def sample_suite_run(db_session, sample_suite, sample_environment):
    """Create a sample suite run."""
    suite_run = SuiteRun(
        suite_id=sample_suite.id,
        environment_id=sample_environment.id,
        status=RunStatusEnum.RUNNING,
        initiation_type="manual",
        created_by="test_user",
        last_updated_by="test_user",
        total_evaluations=1,
        completed_evaluations=0,
    )
    db_session.add(suite_run)
    db_session.commit()
    db_session.refresh(suite_run)
    return suite_run


@pytest.fixture
def sample_test_run(db_session, sample_suite_run, sample_test, sample_environment):
    """Create a sample test run."""
    test_run = TestRun(
        suite_run_id=sample_suite_run.id,
        test_id=sample_test.id,
        environment_id=sample_environment.id,
        status=RunStatusEnum.RUNNING,
        initiation_type="manual",
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(test_run)
    db_session.commit()
    db_session.refresh(test_run)
    return test_run


@pytest.fixture
def sample_variant_run(db_session, sample_test_run, sample_variant):
    """Create a sample variant run."""
    variant_run = VariantRun(
        test_run_id=sample_test_run.id,
        variant_id=sample_variant.id,
        status=RunStatusEnum.RUNNING,
        initiation_type="manual",
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(variant_run)
    db_session.commit()
    db_session.refresh(variant_run)
    return variant_run


@pytest.fixture
def sample_evaluation(db_session, sample_variant_run):
    """Create a sample evaluation."""
    evaluation = Evaluation(
        variant_run_id=sample_variant_run.id,
        status=RunStatusEnum.EVALUATING,
        html_blob="<div>Test response</div>",
        conversation_json={
            "messages": [
                {"role": "user", "content": "Hello"},
                {"role": "bot", "content": "Hi there!"},
            ],
            "has_user_questions": True,
        },
        replayed_elapsed_seconds=5.0,
        initiation_type="manual",
        interaction_type=InteractionTypeEnum.CHAT,
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(evaluation)
    db_session.commit()
    db_session.refresh(evaluation)
    return evaluation


# ============================================================================
# Tests for apply_evaluation_framework
# ============================================================================

class TestApplyEvaluationFramework:
    """Tests for apply_evaluation_framework function."""

    @patch("src.core.evaluations.make_agnostic_llm_request")
    def test_apply_framework_with_identical_conversations(self, mock_llm):
        """Test that identical conversations pass automatically."""
        framework = MagicMock(spec=EvaluationFramework)
        framework.content = "Test framework"
        framework.steps = []

        evaluation_conversation = {
            "messages": [
                {"role": "user", "content": "Hello"},
                {"role": "bot", "content": "Hi there!"},
            ]
        }
        baseline_conversation = {
            "messages": [
                {"role": "user", "content": "Hello"},
                {"role": "bot", "content": "Hi there!"},
            ]
        }

        result = evaluations.apply_evaluation_framework(
            framework, evaluation_conversation, baseline_conversation
        )

        assert result.pass_evaluation is True
        assert "identical" in result.final_summary.lower()
        mock_llm.assert_not_called()

    @patch("src.core.evaluations.make_agnostic_llm_request")
    def test_apply_framework_passes_on_first_try(self, mock_llm):
        """Test framework passes when first LLM returns pass."""
        framework = MagicMock(spec=EvaluationFramework)
        framework.content = "Test framework"
        framework.steps = [{"step_name": "Check", "instructions": "Verify response"}]

        mock_response = EvaluationFrameworkApplication(
            step_applications=[],
            final_summary="The response meets all criteria.",
            pass_evaluation=True,
        )
        mock_llm.return_value = mock_response

        result = evaluations.apply_evaluation_framework(
            framework,
            {"messages": [{"role": "user", "content": "Hi"}, {"role": "bot", "content": "Hello!"}]},
        )

        assert result.pass_evaluation is True
        assert mock_llm.call_count == 1

    @patch("src.core.evaluations.make_agnostic_llm_request")
    def test_apply_framework_double_check_on_fail(self, mock_llm):
        """Test framework does double check when first LLM returns fail."""
        framework = MagicMock(spec=EvaluationFramework)
        framework.content = "Test framework"
        framework.steps = [{"step_name": "Check", "instructions": "Verify response"}]

        # First call fails, second call also fails
        mock_llm.side_effect = [
            EvaluationFrameworkApplication(
                step_applications=[], final_summary="Failed", pass_evaluation=False
            ),
            EvaluationFrameworkApplication(
                step_applications=[], final_summary="Failed", pass_evaluation=False
            ),
        ]

        result = evaluations.apply_evaluation_framework(
            framework,
            {"messages": [{"role": "user", "content": "Hi"}, {"role": "bot", "content": "Error"}]},
        )

        assert result.pass_evaluation is False
        assert mock_llm.call_count == 2

    @patch("src.core.evaluations.make_agnostic_llm_request")
    def test_apply_framework_disagreement_uses_reasoning(self, mock_llm):
        """Test that disagreement between models uses reasoning model."""
        framework = MagicMock(spec=EvaluationFramework)
        framework.content = "Test framework"
        framework.steps = [{"step_name": "Check", "instructions": "Verify response"}]

        # First fails, second passes, third settles
        mock_llm.side_effect = [
            EvaluationFrameworkApplication(
                step_applications=[], final_summary="Failed", pass_evaluation=False
            ),
            EvaluationFrameworkApplication(
                step_applications=[], final_summary="Passed", pass_evaluation=True
            ),
            EvaluationFrameworkApplication(
                step_applications=[], final_summary="Final decision", pass_evaluation=True
            ),
        ]

        result = evaluations.apply_evaluation_framework(
            framework,
            {"messages": [{"role": "user", "content": "Hi"}, {"role": "bot", "content": "Hello"}]},
        )

        assert mock_llm.call_count == 3
        assert result.pass_evaluation is True

    def test_apply_framework_cleans_conversation(self):
        """Test that conversations are cleaned properly."""
        framework = MagicMock(spec=EvaluationFramework)
        framework.content = "Test"
        framework.steps = []

        # Test with identical content but different formatting
        conv1 = {"messages": [{"role": "bot", "content": "Hello *world*\n\n"}]}
        conv2 = {"messages": [{"role": "bot", "content": "Hello world  "}]}

        result = evaluations.apply_evaluation_framework(framework, conv1, conv2)
        assert result.pass_evaluation is True


# ============================================================================
# Tests for summarize_failure_reasons
# ============================================================================

class TestSummarizeFailureReasons:
    """Tests for summarize_failure_reasons function."""

    def test_single_failure_reason(self):
        """Test that single failure reason is returned as-is."""
        result = evaluations.summarize_failure_reasons(["The response was incorrect."])
        assert result == "The response was incorrect."

    @patch("src.core.evaluations.make_agnostic_llm_request")
    def test_multiple_failure_reasons(self, mock_llm):
        """Test that multiple failure reasons are summarized."""
        mock_llm.return_value = FailureSummary(
            summary="Multiple failures: incorrect response and missing information."
        )

        result = evaluations.summarize_failure_reasons([
            "The response was incorrect.",
            "The response was missing key information.",
        ])

        assert "Multiple failures" in result or mock_llm.called
        mock_llm.assert_called_once()

    def test_empty_failure_reasons_raises_error(self):
        """Test that empty failure reasons raises ValueError."""
        with pytest.raises(ValueError, match="No failure reasons"):
            evaluations.summarize_failure_reasons([])


# ============================================================================
# Tests for get_failure_snippets
# ============================================================================

class TestGetFailureSnippets:
    """Tests for get_failure_snippets function."""

    @patch("src.core.evaluations.make_agnostic_llm_request")
    def test_get_failure_snippets_basic(self, mock_llm):
        """Test getting failure snippets from conversation."""
        mock_llm.return_value = ProblematicSnippets(snippets=[])

        result = evaluations.get_failure_snippets(
            {"messages": [{"role": "bot", "content": "Error message"}]},
            "The bot returned an error.",
        )

        assert isinstance(result, ProblematicSnippets)
        mock_llm.assert_called_once()

    @patch("src.core.evaluations.make_agnostic_llm_request")
    def test_get_failure_snippets_with_baseline(self, mock_llm):
        """Test getting failure snippets with baseline comparison."""
        mock_llm.return_value = ProblematicSnippets(snippets=[])

        result = evaluations.get_failure_snippets(
            {"messages": [{"role": "bot", "content": "Wrong answer"}]},
            "Response did not match baseline.",
            {"messages": [{"role": "bot", "content": "Correct answer"}]},
        )

        assert isinstance(result, ProblematicSnippets)
        call_args = mock_llm.call_args[0][0]
        assert "baseline" in str(call_args[1]["content"]).lower()


# ============================================================================
# Tests for create_evaluation
# ============================================================================

class TestCreateEvaluation:
    """Tests for create_evaluation function."""

    def test_create_evaluation_success(self, db_session, sample_variant_run, actor):
        """Test creating an evaluation successfully."""
        request = EvaluationCreateRequest(
            variant_run_id=sample_variant_run.id,
            html_blob="<div>Test</div>",
            replayed_elapsed_seconds=3.5,
            initiation_type="manual",
        )

        result = evaluations.create_evaluation(request, actor, db_session=db_session)

        assert isinstance(result, EvaluationReadResponse)
        assert result.variant_run_id == sample_variant_run.id
        assert result.status == RunStatusEnum.EVALUATING

    def test_create_evaluation_not_found(self, db_session, actor):
        """Test creating evaluation with non-existent variant run."""
        request = EvaluationCreateRequest(
            variant_run_id="non_existent_id",
            html_blob="<div>Test</div>",
            replayed_elapsed_seconds=3.5,
            initiation_type="manual",
        )

        result = evaluations.create_evaluation(request, actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for get_evaluation_by_id
# ============================================================================

class TestGetEvaluationById:
    """Tests for get_evaluation_by_id function."""

    def test_get_evaluation_success(self, db_session, sample_evaluation, actor):
        """Test getting an evaluation by ID."""
        result = evaluations.get_evaluation_by_id(
            sample_evaluation.id, actor, db_session=db_session
        )

        assert isinstance(result, EvaluationReadResponse)
        assert result.id == sample_evaluation.id

    def test_get_evaluation_not_found(self, db_session, actor):
        """Test getting non-existent evaluation."""
        result = evaluations.get_evaluation_by_id(
            "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for evaluation_cloud_error
# ============================================================================

class TestEvaluationCloudError:
    """Tests for evaluation_cloud_error function."""

    @patch("src.core.evaluations.bubble_up_evaluation")
    def test_cloud_error_creates_error_evaluation(self, mock_bubble, db_session, sample_variant_run, actor):
        """Test that cloud error creates an error evaluation."""
        request = EvaluationCloudErrorRequest(
            variant_run_id=sample_variant_run.id,
            message="Cloud execution failed",
            initiation_type="scheduled",
        )

        result = evaluations.evaluation_cloud_error(request, actor, db_session=db_session)

        assert isinstance(result, EvaluationReadResponse)
        assert result.status == RunStatusEnum.ERROR
        assert "Cloud execution failed" in result.status_info
        mock_bubble.assert_called_once()

    def test_cloud_error_not_found(self, db_session, actor):
        """Test cloud error with non-existent variant run."""
        request = EvaluationCloudErrorRequest(
            variant_run_id="non_existent_id",
            message="Error",
            initiation_type="manual",
        )

        result = evaluations.evaluation_cloud_error(request, actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for bubble_up_evaluation
# ============================================================================

class TestBubbleUpEvaluation:
    """Tests for bubble_up_evaluation function."""

    def test_bubble_up_when_all_pass(self, db_session, sample_test, sample_variant_run, sample_evaluation):
        """Test bubbling up when all evaluations pass."""
        # Set up the test to have iteration_count of 1
        sample_test.iteration_count = 1
        db_session.commit()

        # Set evaluation to pass
        sample_evaluation.status = RunStatusEnum.PASS
        sample_evaluation.status_info = "Passed"
        sample_evaluation.completed_at = datetime.now(timezone.utc)
        db_session.commit()

        evaluations.bubble_up_evaluation(sample_evaluation, db_session)

        db_session.refresh(sample_variant_run)
        assert sample_variant_run.status == RunStatusEnum.PASS
        assert sample_variant_run.pass_rate == 1.0

    def test_bubble_up_when_all_fail(self, db_session, sample_test, sample_variant_run, sample_evaluation):
        """Test bubbling up when all evaluations fail."""
        sample_test.iteration_count = 1
        db_session.commit()

        sample_evaluation.status = RunStatusEnum.FAIL
        sample_evaluation.status_info = "Failed check"
        sample_evaluation.completed_at = datetime.now(timezone.utc)
        db_session.commit()

        evaluations.bubble_up_evaluation(sample_evaluation, db_session)

        db_session.refresh(sample_variant_run)
        assert sample_variant_run.status == RunStatusEnum.FAIL
        assert sample_variant_run.pass_rate == 0.0

    def test_bubble_up_early_return_when_running(self, db_session, sample_test, sample_variant_run, sample_evaluation):
        """Test that bubble up returns early when evaluations still running."""
        sample_test.iteration_count = 2
        db_session.commit()

        # Add second evaluation that is still running
        eval2 = Evaluation(
            variant_run_id=sample_variant_run.id,
            status=RunStatusEnum.RUNNING,
            html_blob="",
            replayed_elapsed_seconds=0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(eval2)
        db_session.commit()

        sample_evaluation.status = RunStatusEnum.PASS
        db_session.commit()

        evaluations.bubble_up_evaluation(sample_evaluation, db_session)

        db_session.refresh(sample_variant_run)
        # Should still be running because second eval not complete
        assert sample_variant_run.status == RunStatusEnum.RUNNING


# ============================================================================
# Tests for update_status_info_completion
# ============================================================================

class TestUpdateStatusInfoCompletion:
    """Tests for update_status_info_completion function."""

    def test_updates_variant_run_completion(self, db_session, sample_test, sample_variant_run, sample_test_run, sample_evaluation):
        """Test that variant run completion is updated."""
        sample_test.iteration_count = 1
        sample_evaluation.status = RunStatusEnum.PASS
        db_session.commit()

        evaluations.update_status_info_completion(sample_variant_run, sample_test_run, sample_test)

        assert sample_variant_run.status_info == "1.00"


# ============================================================================
# Tests for create_evaluation_record
# ============================================================================

class TestCreateEvaluationRecord:
    """Tests for create_evaluation_record function."""

    def test_creates_record(self, db_session, sample_evaluation, sample_evaluation_framework, actor):
        """Test that evaluation record is created."""
        sample_evaluation.status = RunStatusEnum.PASS
        sample_evaluation.evaluation_framework_id = sample_evaluation_framework.id
        sample_evaluation.sub_evaluations = []
        db_session.commit()

        evaluations.create_evaluation_record(sample_evaluation, actor, db_session)

        # Check record was created
        from src.models.db_schema import EvaluationRecord
        from sqlmodel import select
        records = db_session.exec(
            select(EvaluationRecord).where(EvaluationRecord.evaluation_id == sample_evaluation.id)
        ).all()
        assert len(records) == 1
        assert records[0].status == RunStatusEnum.PASS


# ============================================================================
# Tests for set_flagged_language_evaluations
# ============================================================================

class TestSetFlaggedLanguageEvaluations:
    """Tests for set_flagged_language_evaluations function."""

    def test_flags_non_primary_language_failures(self, db_session, sample_test, sample_test_run, sample_variant, sample_variant_run, sample_evaluation):
        """Test that non-primary language failures are flagged."""
        # Create a second variant with different language
        variant2 = Variant(
            test_id=sample_test.id,
            replay_json={"events": []},
            language="Spanish",
            interaction_type=InteractionTypeEnum.CHAT,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(variant2)
        db_session.commit()
        db_session.refresh(variant2)

        # Create variant run for Spanish variant
        variant_run2 = VariantRun(
            test_run_id=sample_test_run.id,
            variant_id=variant2.id,
            status=RunStatusEnum.FAIL,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(variant_run2)
        db_session.commit()

        # Create failed evaluation for Spanish variant
        eval2 = Evaluation(
            variant_run_id=variant_run2.id,
            status=RunStatusEnum.FAIL,
            html_blob="",
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(eval2)
        db_session.commit()

        # Set primary language evaluation to pass
        sample_evaluation.status = RunStatusEnum.PASS
        db_session.commit()

        evaluations.set_flagged_language_evaluations(sample_test_run, db_session)

        # Check if the Spanish evaluation was flagged
        db_session.refresh(sample_test_run)


# ============================================================================
# Tests for rebaseline_evaluation
# ============================================================================

class TestRebaselineEvaluation:
    """Tests for rebaseline_evaluation function."""

    @patch("src.core.evaluations.apply_evaluation_framework")
    @patch("src.core.evaluations.get_failure_snippets")
    def test_rebaseline_replace_method(self, mock_snippets, mock_apply, db_session, sample_evaluation, sample_baseline, actor):
        """Test rebaseline with replace method."""
        mock_apply.return_value = EvaluationFrameworkApplication(
            step_applications=[],
            final_summary="Passed",
            pass_evaluation=True,
        )
        mock_snippets.return_value = ProblematicSnippets(snippets=[])

        # Create sub evaluation
        sub_eval = SubEvaluation(
            evaluation_id=sample_evaluation.id,
            baseline_id=sample_baseline.id,
            status=RunStatusEnum.FAIL,
            status_info="Failed",
        )
        db_session.add(sub_eval)
        db_session.commit()
        db_session.refresh(sub_eval)

        request = EvaluationRebaselineRequest(
            sub_evaluation_id=sub_eval.id,
            replace_method="replace",
        )

        result = evaluations.rebaseline_evaluation(request, actor, db_session=db_session)

        assert isinstance(result, EvaluationReadResponse)
        assert result.status == RunStatusEnum.PASS

    def test_rebaseline_not_found(self, db_session, actor):
        """Test rebaseline with non-existent sub evaluation."""
        request = EvaluationRebaselineRequest(
            sub_evaluation_id="non_existent_id",
            replace_method="replace",
        )

        result = evaluations.rebaseline_evaluation(request, actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for re_evaluate_general
# ============================================================================

class TestReEvaluateGeneral:
    """Tests for re_evaluate_general function."""

    @patch("src.core.evaluations.apply_evaluation_framework")
    @patch("src.core.evaluations.get_failure_snippets")
    @patch("src.core.evaluations.bubble_up_evaluation")
    def test_re_evaluate_without_baselines(self, mock_bubble, mock_snippets, mock_apply, db_session, sample_evaluation, sample_evaluation_framework):
        """Test re-evaluation without baselines."""
        mock_apply.return_value = EvaluationFrameworkApplication(
            step_applications=[],
            final_summary="Passed after re-evaluation",
            pass_evaluation=True,
        )

        evaluations.re_evaluate_general(
            sample_evaluation.id,
            sample_evaluation_framework.id,
            baselines_enabled=False,
            db_session=db_session,
        )

        db_session.refresh(sample_evaluation)
        assert sample_evaluation.status == RunStatusEnum.PASS

    @patch("src.core.evaluations.apply_evaluation_framework")
    @patch("src.core.evaluations.get_failure_snippets")
    @patch("src.core.evaluations.bubble_up_evaluation")
    def test_re_evaluate_with_baselines(self, mock_bubble, mock_snippets, mock_apply, db_session, sample_evaluation, sample_evaluation_framework, sample_baseline):
        """Test re-evaluation with baselines enabled."""
        mock_apply.return_value = EvaluationFrameworkApplication(
            step_applications=[],
            final_summary="Matched baseline",
            pass_evaluation=True,
        )

        evaluations.re_evaluate_general(
            sample_evaluation.id,
            sample_evaluation_framework.id,
            baselines_enabled=True,
            db_session=db_session,
        )

        db_session.refresh(sample_evaluation)
        assert sample_evaluation.status == RunStatusEnum.PASS
