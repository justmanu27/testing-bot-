"""
Unit tests for src/core/suite_runs.py

This module tests suite run execution, creation, failure category computation,
queue evaluation jobs, and concurrency management.
"""
import pytest
from datetime import datetime, timezone
from unittest.mock import patch, MagicMock

from src.core import suite_runs
from src.models.api_schema import (
    BadRequestResponse,
    InvalidPermissionsResponse,
    ListSuiteRunReadResponse,
    NotFoundResponse,
    SuccessResponse,
    SuiteRunCreateRequest,
    SuiteRunExecuteRequest,
    SuiteRunReadResponse,
    SuiteRunRebaselineRequest,
    SuiteRunUpdateRequest,
)
from src.models.db_schema import (
    Bot,
    Environment,
    Suite,
    SuiteRun,
    SuiteRunSchedule,
    Test,
    TestRun,
    Variant,
    VariantRun,
    Evaluation,
)
from src.models.enums import InteractionTypeEnum, RunStatusEnum, SuiteStatusEnum
from src.models.llm_evals import FailureCategories, FailureCategory, FailureClassification


# ============================================================================
# Fixtures for Suite Runs Tests
# ============================================================================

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
        total_evaluations=3,
        completed_evaluations=0,
        concurrency_limit=5,
    )
    db_session.add(suite_run)
    db_session.commit()
    db_session.refresh(suite_run)
    return suite_run


@pytest.fixture
def completed_suite_run(db_session, sample_suite, sample_environment):
    """Create a completed suite run."""
    suite_run = SuiteRun(
        suite_id=sample_suite.id,
        environment_id=sample_environment.id,
        status=RunStatusEnum.PASS,
        initiation_type="manual",
        created_by="test_user",
        last_updated_by="test_user",
        total_evaluations=3,
        completed_evaluations=3,
        pass_rate=1.0,
        completed_at=datetime.now(timezone.utc),
    )
    db_session.add(suite_run)
    db_session.commit()
    db_session.refresh(suite_run)
    return suite_run


@pytest.fixture
def sample_schedule(db_session, sample_suite, sample_environment):
    """Create a sample schedule."""
    schedule = SuiteRunSchedule(
        suite_id=sample_suite.id,
        environment_id=sample_environment.id,
        schedule="cron(0 9 * * *)",
        timezone="UTC",
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(schedule)
    db_session.commit()
    db_session.refresh(schedule)
    return schedule


# ============================================================================
# Tests for execute_suite_run
# ============================================================================

class TestExecuteSuiteRun:
    """Tests for execute_suite_run function."""

    @patch("src.core.suite_runs.queue_evaluation_jobs")
    @patch("src.core.suite_runs.create_suite_run_concurrency_limit")
    def test_execute_suite_run_success(self, mock_concurrency, mock_queue, db_session, sample_suite, sample_environment, sample_test, sample_variant, actor):
        """Test successful suite run execution."""
        # Enable test for full run
        sample_test.full_run_enabled = True
        db_session.commit()

        request = SuiteRunExecuteRequest(
            suite_id=sample_suite.id,
            environment_id=sample_environment.id,
            initiation_type="manual",
            concurrency_limit=5,
        )

        result = suite_runs.execute_suite_run(request, actor, db_session=db_session)

        assert isinstance(result, SuiteRunReadResponse)
        assert result.status == RunStatusEnum.RUNNING
        assert result.concurrency_limit == 5
        mock_concurrency.assert_called_once()
        mock_queue.assert_called_once()

    @patch("src.core.suite_runs.queue_evaluation_jobs")
    @patch("src.core.suite_runs.create_suite_run_concurrency_limit")
    def test_execute_suite_run_default_concurrency(self, mock_concurrency, mock_queue, db_session, sample_suite, sample_environment, sample_test, sample_variant, actor):
        """Test execution with default concurrency limit."""
        sample_test.full_run_enabled = True
        db_session.commit()

        request = SuiteRunExecuteRequest(
            suite_id=sample_suite.id,
            environment_id=sample_environment.id,
            initiation_type="manual",
        )

        result = suite_runs.execute_suite_run(request, actor, db_session=db_session)

        assert result.concurrency_limit == 10  # Default

    @patch("src.core.suite_runs.delete_local_schedule")
    def test_execute_suite_run_invalid_schedule(self, mock_delete, db_session, sample_suite, sample_environment, actor):
        """Test execution with non-existent schedule."""
        request = SuiteRunExecuteRequest(
            suite_id=sample_suite.id,
            environment_id=sample_environment.id,
            initiation_type="scheduled",
            schedule_id="non_existent_schedule",
        )

        result = suite_runs.execute_suite_run(request, actor, db_session=db_session)

        assert isinstance(result, BadRequestResponse)
        mock_delete.assert_called_once()

    @patch("src.core.suite_runs.queue_evaluation_jobs")
    @patch("src.core.suite_runs.create_suite_run_concurrency_limit")
    def test_execute_suite_run_with_schedule(self, mock_concurrency, mock_queue, db_session, sample_suite, sample_environment, sample_test, sample_variant, sample_schedule, actor):
        """Test execution with valid schedule."""
        sample_test.full_run_enabled = True
        db_session.commit()

        request = SuiteRunExecuteRequest(
            suite_id=sample_suite.id,
            environment_id=sample_environment.id,
            initiation_type="scheduled",
            schedule_id=sample_schedule.id,
        )

        result = suite_runs.execute_suite_run(request, actor, db_session=db_session)

        assert isinstance(result, SuiteRunReadResponse)
        db_session.refresh(sample_schedule)
        assert sample_schedule.count_past_runs == 1


# ============================================================================
# Tests for create_suite_run
# ============================================================================

class TestCreateSuiteRun:
    """Tests for create_suite_run function."""

    def test_create_suite_run_success(self, db_session, sample_suite, sample_environment, actor):
        """Test successful suite run creation."""
        request = SuiteRunCreateRequest(
            suite_id=sample_suite.id,
            environment_id=sample_environment.id,
            initiation_type="manual",
        )

        result = suite_runs.create_suite_run(request, actor, db_session=db_session)

        assert isinstance(result, SuiteRunReadResponse)
        assert result.status == RunStatusEnum.RUNNING

    def test_create_suite_run_with_concurrency(self, db_session, sample_suite, sample_environment, actor):
        """Test creation with custom concurrency limit."""
        request = SuiteRunCreateRequest(
            suite_id=sample_suite.id,
            environment_id=sample_environment.id,
            initiation_type="manual",
            concurrency_limit=3,
        )

        result = suite_runs.create_suite_run(request, actor, db_session=db_session)

        assert result.concurrency_limit == 3


# ============================================================================
# Tests for get_suite_run_by_id
# ============================================================================

class TestGetSuiteRunById:
    """Tests for get_suite_run_by_id function."""

    @patch("src.core.suite_runs.get_suite_run_concurrency_count")
    def test_get_suite_run_success(self, mock_concurrency, db_session, sample_suite_run, actor):
        """Test getting suite run by ID."""
        mock_concurrency.return_value = 3

        result = suite_runs.get_suite_run_by_id(sample_suite_run.id, actor, db_session=db_session)

        assert isinstance(result, SuiteRunReadResponse)
        assert result.id == sample_suite_run.id
        assert result.concurrency_count == 3

    def test_get_suite_run_not_found(self, db_session, actor):
        """Test getting non-existent suite run."""
        result = suite_runs.get_suite_run_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for update_suite_run_by_id
# ============================================================================

class TestUpdateSuiteRunById:
    """Tests for update_suite_run_by_id function."""

    def test_update_suite_run_success(self, db_session, sample_suite_run, actor):
        """Test updating suite run."""
        request = SuiteRunUpdateRequest(name="Updated Name")

        result = suite_runs.update_suite_run_by_id(
            sample_suite_run.id, request, actor, db_session=db_session
        )

        assert isinstance(result, SuiteRunReadResponse)
        assert result.name == "Updated Name"

    def test_update_suite_run_not_found(self, db_session, actor):
        """Test updating non-existent suite run."""
        request = SuiteRunUpdateRequest(name="Updated")

        result = suite_runs.update_suite_run_by_id(
            "non_existent_id", request, actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for get_suite_runs_by_suite_id
# ============================================================================

class TestGetSuiteRunsBySuiteId:
    """Tests for get_suite_runs_by_suite_id function."""

    @patch("src.core.suite_runs.get_suite_run_concurrency_count")
    def test_get_suite_runs_success(self, mock_concurrency, db_session, sample_suite, sample_suite_run, actor):
        """Test getting suite runs by suite ID."""
        mock_concurrency.return_value = 0

        result = suite_runs.get_suite_runs_by_suite_id(
            sample_suite.id, actor, None, 10, 1, db_session=db_session
        )

        assert isinstance(result, ListSuiteRunReadResponse)
        assert len(result.data) >= 1

    def test_get_suite_runs_not_found(self, db_session, actor):
        """Test getting suite runs for non-existent suite."""
        result = suite_runs.get_suite_runs_by_suite_id(
            "non_existent_id", actor, None, 10, 1, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    @patch("src.core.suite_runs.get_suite_run_concurrency_count")
    def test_get_suite_runs_with_environment_filter(self, mock_concurrency, db_session, sample_suite, sample_environment, sample_suite_run, actor):
        """Test filtering by environment ID."""
        mock_concurrency.return_value = 0

        result = suite_runs.get_suite_runs_by_suite_id(
            sample_suite.id, actor, sample_environment.id, 10, 1, db_session=db_session
        )

        assert isinstance(result, ListSuiteRunReadResponse)
        for sr in result.data:
            assert sr.environment_id == sample_environment.id


# ============================================================================
# Tests for get_suite_runs_by_environment_id
# ============================================================================

class TestGetSuiteRunsByEnvironmentId:
    """Tests for get_suite_runs_by_environment_id function."""

    @patch("src.core.suite_runs.get_suite_run_concurrency_count")
    def test_get_suite_runs_by_environment(self, mock_concurrency, db_session, sample_environment, sample_suite_run, actor):
        """Test getting suite runs by environment ID."""
        mock_concurrency.return_value = 0

        result = suite_runs.get_suite_runs_by_environment_id(
            sample_environment.id, actor, 10, 1, db_session=db_session
        )

        assert isinstance(result, ListSuiteRunReadResponse)

    def test_get_suite_runs_environment_not_found(self, db_session, actor):
        """Test getting suite runs for non-existent environment."""
        result = suite_runs.get_suite_runs_by_environment_id(
            "non_existent_id", actor, 10, 1, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for suite_run_stop_by_id
# ============================================================================

class TestSuiteRunStopById:
    """Tests for suite_run_stop_by_id function."""

    @patch("src.core.suite_runs.delete_suite_run_concurrency_limit")
    def test_stop_running_suite_run(self, mock_delete, db_session, sample_suite_run, actor):
        """Test stopping a running suite run."""
        result = suite_runs.suite_run_stop_by_id(sample_suite_run.id, actor, db_session=db_session)

        assert isinstance(result, SuiteRunReadResponse)
        assert result.status == RunStatusEnum.STOPPED
        mock_delete.assert_called_once()

    def test_stop_already_stopped_suite_run(self, db_session, completed_suite_run, actor):
        """Test stopping an already completed suite run."""
        result = suite_runs.suite_run_stop_by_id(completed_suite_run.id, actor, db_session=db_session)

        assert isinstance(result, SuiteRunReadResponse)
        assert result.status == RunStatusEnum.PASS  # Unchanged

    def test_stop_suite_run_not_found(self, db_session, actor):
        """Test stopping non-existent suite run."""
        result = suite_runs.suite_run_stop_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for delete_suite_run_by_id
# ============================================================================

class TestDeleteSuiteRunById:
    """Tests for delete_suite_run_by_id function."""

    @patch("src.core.suite_runs.delete_suite_run_concurrency_limit")
    def test_delete_suite_run_success(self, mock_delete, db_session, sample_suite_run, actor):
        """Test deleting suite run."""
        suite_run_id = sample_suite_run.id
        result = suite_runs.delete_suite_run_by_id(suite_run_id, actor, db_session=db_session)

        assert isinstance(result, SuccessResponse)
        mock_delete.assert_called_once()

    def test_delete_suite_run_not_found(self, db_session, actor):
        """Test deleting non-existent suite run."""
        result = suite_runs.delete_suite_run_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for stop_all_suite_runs
# ============================================================================

class TestStopAllSuiteRuns:
    """Tests for stop_all_suite_runs function."""

    @patch("src.core.suite_runs.delete_suite_run_concurrency_limit")
    def test_stop_all_suite_runs(self, mock_delete, db_session, sample_suite_run, actor):
        """Test stopping all suite runs."""
        result = suite_runs.stop_all_suite_runs(actor, db_session=db_session)

        assert isinstance(result, SuccessResponse)


# ============================================================================
# Tests for compute_failure_categories
# ============================================================================

class TestComputeFailureCategories:
    """Tests for compute_failure_categories function."""

    @patch("src.core.suite_runs.make_agnostic_llm_request")
    def test_compute_categories_no_failures(self, mock_llm, db_session, sample_suite_run):
        """Test that no categories are computed when no failures."""
        suite_runs.compute_failure_categories(sample_suite_run, db_session)

        mock_llm.assert_not_called()

    @patch("src.core.suite_runs.inner_compute_failure_categories")
    @patch("src.core.suite_runs.make_agnostic_llm_request")
    def test_compute_categories_with_failures(self, mock_llm, mock_inner, db_session, sample_suite_run, sample_test):
        """Test computing failure categories with failed evaluations."""
        # Create test run with failed evaluation
        test_run = TestRun(
            suite_run_id=sample_suite_run.id,
            test_id=sample_test.id,
            environment_id=sample_suite_run.environment_id,
            status=RunStatusEnum.FAIL,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(test_run)
        db_session.commit()

        variant = db_session.exec(
            __import__("sqlmodel").select(Variant).where(Variant.test_id == sample_test.id)
        ).first()

        variant_run = VariantRun(
            test_run_id=test_run.id,
            variant_id=variant.id,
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
            status_info="Failed test",
            html_blob="",
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(evaluation)
        db_session.commit()

        mock_llm.return_value = FailureCategories(categories=[
            FailureCategory(id="cat1", name="Error", description="Error category")
        ])
        mock_inner.return_value = []

        suite_runs.compute_failure_categories(sample_suite_run, db_session)

        mock_llm.assert_called_once()


# ============================================================================
# Tests for inner_compute_failure_categories
# ============================================================================

class TestInnerComputeFailureCategories:
    """Tests for inner_compute_failure_categories function."""

    @patch("src.core.suite_runs.make_agnostic_llm_request")
    def test_inner_compute_assigns_evaluations(self, mock_llm, db_session, sample_suite_run, sample_test):
        """Test that evaluations are assigned to categories."""
        # Setup
        test_run = TestRun(
            suite_run_id=sample_suite_run.id,
            test_id=sample_test.id,
            environment_id=sample_suite_run.environment_id,
            status=RunStatusEnum.FAIL,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(test_run)
        db_session.commit()

        variant = db_session.exec(
            __import__("sqlmodel").select(Variant).where(Variant.test_id == sample_test.id)
        ).first()

        variant_run = VariantRun(
            test_run_id=test_run.id,
            variant_id=variant.id,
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
            status_info="Error occurred",
            html_blob="",
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
            completed_at=datetime.now(timezone.utc),
        )
        db_session.add(evaluation)
        db_session.commit()

        categories = FailureCategories(categories=[
            FailureCategory(id="cat1", name="Errors", description="Error failures")
        ])

        mock_llm.return_value = FailureClassification(category_id="cat1")

        result = suite_runs.inner_compute_failure_categories([evaluation], categories)

        assert len(result) == 1
        assert result[0]["name"] == "Errors"
        assert len(result[0]["evaluations"]) == 1


# ============================================================================
# Tests for queue_evaluation_jobs
# ============================================================================

class TestQueueEvaluationJobs:
    """Tests for queue_evaluation_jobs function."""

    @patch("src.core.suite_runs.add_evaluation_jobs_sync")
    def test_queue_jobs_success(self, mock_add):
        """Test successful job queueing."""
        mock_add.return_value = 5

        events = [{"test": "event1"}, {"test": "event2"}]
        suite_runs.queue_evaluation_jobs(events, max_concurrency=3)

        mock_add.assert_called_once_with(events, 3)

    @patch("src.core.suite_runs.add_evaluation_jobs_sync")
    @patch("src.core.suite_runs.send_alert")
    def test_queue_jobs_handles_error(self, mock_alert, mock_add):
        """Test error handling in job queueing."""
        mock_add.side_effect = Exception("Queue error")

        events = [{"test": "event"}]
        suite_runs.queue_evaluation_jobs(events, max_concurrency=1)

        mock_alert.assert_called_once()


# ============================================================================
# Tests for concurrency management
# ============================================================================

class TestConcurrencyManagement:
    """Tests for concurrency limit functions."""

    @patch("src.core.suite_runs.create_suite_run_concurrency")
    def test_create_concurrency_limit(self, mock_create, sample_suite_run):
        """Test creating concurrency limit."""
        suite_runs.create_suite_run_concurrency_limit(sample_suite_run)

        mock_create.assert_called_once_with(sample_suite_run.id, 5)

    @patch("src.core.suite_runs.delete_suite_run_concurrency")
    def test_delete_concurrency_limit(self, mock_delete, sample_suite_run):
        """Test deleting concurrency limit."""
        suite_runs.delete_suite_run_concurrency_limit(sample_suite_run)

        mock_delete.assert_called_once_with(sample_suite_run.id)

    @patch("src.core.suite_runs.get_suite_run_concurrency")
    def test_get_concurrency_count(self, mock_get, sample_suite_run):
        """Test getting concurrency count."""
        mock_get.return_value = {"active_count": 3}

        result = suite_runs.get_suite_run_concurrency_count(sample_suite_run)

        assert result == 3

    @patch("src.core.suite_runs.get_suite_run_concurrency")
    def test_get_concurrency_count_not_running(self, mock_get, completed_suite_run):
        """Test that non-running suite returns 0."""
        result = suite_runs.get_suite_run_concurrency_count(completed_suite_run)

        assert result == 0
        mock_get.assert_not_called()


# ============================================================================
# Tests for get_total_evaluations
# ============================================================================

class TestGetTotalEvaluations:
    """Tests for get_total_evaluations function."""

    def test_calculates_total(self, db_session, sample_suite, sample_test):
        """Test total evaluation calculation."""
        sample_test.full_run_enabled = True
        sample_test.iteration_count = 3
        sample_test.variant_count = 2
        db_session.commit()

        result = suite_runs.get_total_evaluations(sample_suite)

        assert result == 6  # 3 iterations * 2 variants

    def test_excludes_disabled_tests(self, db_session, sample_suite, sample_test):
        """Test that disabled tests are excluded."""
        sample_test.full_run_enabled = False
        sample_test.iteration_count = 5
        sample_test.variant_count = 2
        db_session.commit()

        result = suite_runs.get_total_evaluations(sample_suite)

        assert result == 0


# ============================================================================
# Tests for recalculate_categories
# ============================================================================

class TestRecalculateCategories:
    """Tests for recalculate_categories function."""

    @patch("src.core.suite_runs.compute_failure_categories")
    def test_recalculate_success(self, mock_compute, db_session, sample_suite_run, actor):
        """Test successful category recalculation."""
        result = suite_runs.recalculate_categories(sample_suite_run.id, actor, db_session=db_session)

        assert isinstance(result, SuiteRunReadResponse)
        mock_compute.assert_called_once()

    def test_recalculate_not_found(self, db_session, actor):
        """Test recalculation for non-existent suite run."""
        result = suite_runs.recalculate_categories("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for rebaseline_suite_run_by_id
# ============================================================================

class TestRebaselineSuiteRunById:
    """Tests for rebaseline_suite_run_by_id function."""

    def test_rebaseline_not_found(self, db_session, actor):
        """Test rebaseline for non-existent suite run."""
        request = SuiteRunRebaselineRequest(
            main_language_only=False,
            failures_only=False,
            replace_existing=False,
        )

        result = suite_runs.rebaseline_suite_run_by_id(
            "non_existent_id", request, actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_rebaseline_success(self, db_session, sample_suite_run, sample_test, sample_variant, actor):
        """Test successful rebaseline."""
        # Create test run
        test_run = TestRun(
            suite_run_id=sample_suite_run.id,
            test_id=sample_test.id,
            environment_id=sample_suite_run.environment_id,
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
            html_blob="<div>Test</div>",
            conversation_json={"messages": []},
            replayed_elapsed_seconds=1.0,
            initiation_type="manual",
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(evaluation)
        db_session.commit()

        request = SuiteRunRebaselineRequest(
            main_language_only=True,
            failures_only=False,
            replace_existing=False,
        )

        result = suite_runs.rebaseline_suite_run_by_id(
            sample_suite_run.id, request, actor, db_session=db_session
        )

        assert isinstance(result, SuiteRunReadResponse)
