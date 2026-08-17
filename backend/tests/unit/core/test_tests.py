"""
Unit tests for src/core/tests.py
"""
import pytest
from unittest.mock import patch, MagicMock

from src.core import tests
from src.models.api_schema import (
    TestCreateRequest,
    TestUpdateRequest,
    TestReadResponse,
    NotFoundResponse,
    ListTestReadResponse,
    TestNameCreateRequest,
    TestNameReadResponse,
)
from src.models.db_schema import Test


class TestCreateTest:
    """Tests for create_test function."""

    def test_create_test_basic(self, db_session, sample_suite, actor):
        """Test creating a basic test."""
        request = TestCreateRequest(
            name="Test Case",
            suite_id=sample_suite.id,
        )

        result = tests.create_test(request, actor, db_session=db_session)

        assert isinstance(result, TestReadResponse)
        assert result.name == "Test Case"
        assert result.suite_id == sample_suite.id
        assert result.use_default_success_criteria == True
        assert result.use_default_iteration_count == True
        assert result.use_default_variant_count == True

    def test_create_test_inherits_suite_defaults(self, db_session, sample_suite, actor):
        """Test that created test inherits suite defaults."""
        request = TestCreateRequest(
            name="Inherited Defaults Test",
            suite_id=sample_suite.id,
        )

        result = tests.create_test(request, actor, db_session=db_session)

        assert isinstance(result, TestReadResponse)
        assert result.success_criteria == sample_suite.default_success_criteria
        assert result.iteration_count == sample_suite.default_iteration_count
        assert result.variant_count == sample_suite.default_variant_count

    def test_create_test_unique_name(self, db_session, sample_suite, actor):
        """Test that duplicate names are made unique."""
        request1 = TestCreateRequest(name="Same Name", suite_id=sample_suite.id)
        request2 = TestCreateRequest(name="Same Name", suite_id=sample_suite.id)

        result1 = tests.create_test(request1, actor, db_session=db_session)
        result2 = tests.create_test(request2, actor, db_session=db_session)

        assert result1.name == "Same Name"
        assert result2.name != "Same Name"  # Should be made unique

    def test_create_test_suite_not_found(self, db_session, actor):
        """Test creating a test with non-existent suite."""
        request = TestCreateRequest(
            name="Orphan Test",
            suite_id="non_existent_suite_id",
        )

        result = tests.create_test(request, actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestGetTestById:
    """Tests for get_test_by_id function."""

    def test_get_test_by_id_success(self, db_session, sample_test, actor):
        """Test getting a test by ID."""
        result = tests.get_test_by_id(sample_test.id, actor, None, db_session=db_session)

        assert isinstance(result, TestReadResponse)
        assert result.id == sample_test.id
        assert result.name == sample_test.name

    def test_get_test_by_id_not_found(self, db_session, actor):
        """Test getting a non-existent test."""
        result = tests.get_test_by_id("non_existent_id", actor, None, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestUpdateTestById:
    """Tests for update_test_by_id function."""

    def test_update_test_name(self, db_session, sample_test, actor):
        """Test updating a test's name."""
        request = TestUpdateRequest(name="Updated Test Name")

        result = tests.update_test_by_id(request, sample_test.id, actor, db_session=db_session)

        assert isinstance(result, TestReadResponse)
        assert result.name == "Updated Test Name"

    def test_update_test_success_criteria(self, db_session, sample_test, actor):
        """Test updating a test's success criteria."""
        request = TestUpdateRequest(
            success_criteria="New success criteria",
            use_default_success_criteria=False,
        )

        result = tests.update_test_by_id(request, sample_test.id, actor, db_session=db_session)

        assert isinstance(result, TestReadResponse)
        assert result.success_criteria == "New success criteria"
        assert result.use_default_success_criteria == False

    def test_update_test_use_default_success_criteria(self, db_session, sample_test, sample_suite, actor):
        """Test updating test to use default success criteria."""
        # First set custom criteria
        request1 = TestUpdateRequest(
            success_criteria="Custom criteria",
            use_default_success_criteria=False,
        )
        tests.update_test_by_id(request1, sample_test.id, actor, db_session=db_session)

        # Then switch back to defaults
        request2 = TestUpdateRequest(use_default_success_criteria=True)
        result = tests.update_test_by_id(request2, sample_test.id, actor, db_session=db_session)

        assert isinstance(result, TestReadResponse)
        assert result.use_default_success_criteria == True
        assert result.success_criteria == sample_suite.default_success_criteria

    def test_update_test_iteration_count(self, db_session, sample_test, actor):
        """Test updating a test's iteration count."""
        request = TestUpdateRequest(
            iteration_count=5,
            use_default_iteration_count=False,
        )

        result = tests.update_test_by_id(request, sample_test.id, actor, db_session=db_session)

        assert isinstance(result, TestReadResponse)
        assert result.iteration_count == 5
        assert result.use_default_iteration_count == False

    def test_update_test_not_found(self, db_session, actor):
        """Test updating a non-existent test."""
        request = TestUpdateRequest(name="New Name")

        result = tests.update_test_by_id(request, "non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)

    def test_update_test_full_run_enabled(self, db_session, sample_test, actor):
        """Test updating test full_run_enabled flag."""
        request = TestUpdateRequest(full_run_enabled=False)

        result = tests.update_test_by_id(request, sample_test.id, actor, db_session=db_session)

        assert isinstance(result, TestReadResponse)
        assert result.full_run_enabled == False


class TestDeleteTestById:
    """Tests for delete_test_by_id function."""

    def test_delete_test_success(self, db_session, sample_test, actor):
        """Test deleting a test."""
        test_id = sample_test.id
        result = tests.delete_test_by_id(test_id, actor, db_session=db_session)

        assert result == {"status": "OK"}
        # Verify test is deleted
        deleted_test = db_session.get(Test, test_id)
        assert deleted_test is None

    def test_delete_test_not_found(self, db_session, actor):
        """Test deleting a non-existent test."""
        result = tests.delete_test_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestGetTestsBySuiteId:
    """Tests for get_tests_by_suite_id function."""

    def test_get_tests_by_suite_id_success(self, db_session, sample_suite, sample_test, actor):
        """Test getting tests by suite ID."""
        result = tests.get_tests_by_suite_id(
            sample_suite.id, actor, None, 100, 1, db_session=db_session
        )

        assert isinstance(result, ListTestReadResponse)
        assert len(result.data) >= 1
        assert any(t.id == sample_test.id for t in result.data)

    def test_get_tests_by_suite_id_not_found(self, db_session, actor):
        """Test getting tests for non-existent suite."""
        result = tests.get_tests_by_suite_id(
            "non_existent_id", actor, None, 100, 1, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_get_tests_by_suite_id_pagination(self, db_session, sample_suite, actor):
        """Test pagination for getting tests."""
        # Create multiple tests
        for i in range(5):
            request = TestCreateRequest(name=f"Test {i}", suite_id=sample_suite.id)
            tests.create_test(request, actor, db_session=db_session)

        result = tests.get_tests_by_suite_id(
            sample_suite.id, actor, None, 2, 1, db_session=db_session
        )

        assert isinstance(result, ListTestReadResponse)
        assert len(result.data) == 2
        assert result.pagination.total_items >= 5


class TestCreateTestName:
    """Tests for create_test_name function."""

    @patch("src.core.tests.make_agnostic_llm_request")
    def test_create_test_name_from_replay_json(self, mock_llm, db_session, actor):
        """Test creating a test name from replay JSON."""
        from src.models.llm_evals import TestName
        mock_llm.return_value = TestName(name="Test Name From Replay")

        request = TestNameCreateRequest(
            replay_json={
                "events": [
                    {"type": "keyup", "content": "What is the weather like today?"},
                ]
            }
        )

        result = tests.create_test_name(request, actor, db_session=db_session)

        assert isinstance(result, TestNameReadResponse)
        assert result.name == "Test Name From Replay"

    def test_create_test_name_no_content(self, db_session, actor):
        """Test creating a test name with no content returns untitled."""
        request = TestNameCreateRequest(
            replay_json={
                "events": [
                    {"type": "keyup", "content": ""},
                ]
            }
        )

        result = tests.create_test_name(request, actor, db_session=db_session)

        assert isinstance(result, TestNameReadResponse)
        assert result.name == "Untitled Test"

    def test_create_test_name_missing_input(self, db_session, actor):
        """Test creating a test name with missing input."""
        request = TestNameCreateRequest()

        result = tests.create_test_name(request, actor, db_session=db_session)

        assert "error" in result
