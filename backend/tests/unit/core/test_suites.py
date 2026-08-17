"""
Unit tests for src/core/suites.py
"""
import pytest
from unittest.mock import patch, MagicMock

from src.core import suites
from src.models.api_schema import (
    SuiteCreateRequest,
    SuiteUpdateRequest,
    SuiteReadResponse,
    NotFoundResponse,
    ListSuiteReadResponse,
)
from src.models.db_schema import Suite
from src.models.enums import SuiteStatusEnum


# Mock LLM responses for suite creation tests
@pytest.fixture(autouse=True)
def mock_llm_for_suites():
    """Mock LLM request function to avoid actual API calls."""
    with patch("src.core.suites.generate_default_success_criteria") as mock:
        mock.return_value = "Mocked success criteria for testing."
        yield mock


class TestCreateSuite:
    """Tests for create_suite function."""

    def test_create_suite_basic(self, db_session, sample_bot, actor):
        """Test creating a basic suite."""
        request = SuiteCreateRequest(
            name="Test Suite",
            bot_id=sample_bot.id,
        )

        result = suites.create_suite(request, actor, db_session=db_session)

        assert isinstance(result, SuiteReadResponse)
        assert result.name == "Test Suite"
        assert result.bot_id == sample_bot.id
        assert result.status == SuiteStatusEnum.READY

    def test_create_suite_with_custom_settings(self, db_session, sample_bot, actor):
        """Test creating a suite with custom settings."""
        request = SuiteCreateRequest(
            name="Custom Suite",
            bot_id=sample_bot.id,
            default_success_criteria="Custom success criteria",
            default_iteration_count=5,
            default_variant_count=3,
        )

        result = suites.create_suite(request, actor, db_session=db_session)

        assert isinstance(result, SuiteReadResponse)
        assert result.default_success_criteria == "Custom success criteria"
        assert result.default_iteration_count == 5
        assert result.default_variant_count == 3

    def test_create_suite_with_description(self, db_session, sample_bot, actor):
        """Test creating a suite with description."""
        request = SuiteCreateRequest(
            name="Described Suite",
            bot_id=sample_bot.id,
            description="This is a test suite description",
        )

        result = suites.create_suite(request, actor, db_session=db_session)

        assert isinstance(result, SuiteReadResponse)
        assert result.description == "This is a test suite description"


class TestGetSuiteById:
    """Tests for get_suite_by_id function."""

    def test_get_suite_by_id_success(self, db_session, sample_suite, actor):
        """Test getting a suite by ID."""
        result = suites.get_suite_by_id(sample_suite.id, actor, db_session=db_session)

        assert isinstance(result, SuiteReadResponse)
        assert result.id == sample_suite.id
        assert result.name == sample_suite.name

    def test_get_suite_by_id_not_found(self, db_session, actor):
        """Test getting a non-existent suite."""
        result = suites.get_suite_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestUpdateSuiteById:
    """Tests for update_suite_by_id function."""

    def test_update_suite_name(self, db_session, sample_suite, actor):
        """Test updating a suite's name."""
        request = SuiteUpdateRequest(name="Updated Suite Name")

        result = suites.update_suite_by_id(request, sample_suite.id, actor, db_session=db_session)

        assert isinstance(result, SuiteReadResponse)
        assert result.name == "Updated Suite Name"

    def test_update_suite_description(self, db_session, sample_suite, actor):
        """Test updating a suite's description."""
        request = SuiteUpdateRequest(description="Updated description")

        result = suites.update_suite_by_id(request, sample_suite.id, actor, db_session=db_session)

        assert isinstance(result, SuiteReadResponse)
        assert result.description == "Updated description"

    def test_update_suite_not_found(self, db_session, actor):
        """Test updating a non-existent suite."""
        request = SuiteUpdateRequest(name="New Name")

        result = suites.update_suite_by_id(request, "non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)

    def test_update_suite_default_success_criteria(self, db_session, sample_suite, actor):
        """Test updating suite default success criteria."""
        request = SuiteUpdateRequest(default_success_criteria="New success criteria")

        result = suites.update_suite_by_id(request, sample_suite.id, actor, db_session=db_session)

        assert isinstance(result, SuiteReadResponse)
        assert result.default_success_criteria == "New success criteria"

    def test_update_suite_default_iteration_count(self, db_session, sample_suite, actor):
        """Test updating suite default iteration count."""
        request = SuiteUpdateRequest(default_iteration_count=10)

        result = suites.update_suite_by_id(request, sample_suite.id, actor, db_session=db_session)

        assert isinstance(result, SuiteReadResponse)
        assert result.default_iteration_count == 10


class TestDeleteSuiteById:
    """Tests for delete_suite_by_id function."""

    def test_delete_suite_success(self, db_session, sample_suite, actor):
        """Test deleting a suite."""
        suite_id = sample_suite.id
        result = suites.delete_suite_by_id(suite_id, actor, db_session=db_session)

        assert result == {"status": "OK"}
        # Verify suite is deleted
        deleted_suite = db_session.get(Suite, suite_id)
        assert deleted_suite is None

    def test_delete_suite_not_found(self, db_session, actor):
        """Test deleting a non-existent suite."""
        result = suites.delete_suite_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestGetSuitesByBotId:
    """Tests for get_suites_by_bot_id function."""

    def test_get_suites_by_bot_id_success(self, db_session, sample_bot, sample_suite, actor):
        """Test getting suites by bot ID."""
        result = suites.get_suites_by_bot_id(sample_bot.id, actor, 100, 1, db_session=db_session)

        assert isinstance(result, ListSuiteReadResponse)
        assert len(result.data) >= 1
        assert any(s.id == sample_suite.id for s in result.data)

    def test_get_suites_by_bot_id_not_found(self, db_session, actor):
        """Test getting suites for non-existent bot."""
        result = suites.get_suites_by_bot_id("non_existent_id", actor, 100, 1, db_session=db_session)

        # Should return NotFoundResponse because bot doesn't exist
        # Note: The implementation returns NotFoundResponse(Bot)
        from src.models.api_schema import NotFoundResponse
        assert isinstance(result, NotFoundResponse)

    def test_get_suites_by_bot_id_pagination(self, db_session, sample_bot, actor):
        """Test pagination for getting suites."""
        # Create multiple suites
        for i in range(5):
            request = SuiteCreateRequest(name=f"Suite {i}", bot_id=sample_bot.id)
            suites.create_suite(request, actor, db_session=db_session)

        result = suites.get_suites_by_bot_id(sample_bot.id, actor, 2, 1, db_session=db_session)

        assert isinstance(result, ListSuiteReadResponse)
        assert len(result.data) == 2
        assert result.pagination.total_items >= 5


class TestGetAllBaselines:
    """Tests for get_all_baselines function."""

    def test_get_all_baselines_success(self, db_session, full_test_hierarchy, actor):
        """Test getting all baselines for a suite."""
        suite_id = full_test_hierarchy["suite"].id

        result = suites.get_all_baselines(suite_id, actor, db_session=db_session)

        assert hasattr(result, "data")
        assert len(result.data) >= 1

    def test_get_all_baselines_not_found(self, db_session, actor):
        """Test getting baselines for non-existent suite."""
        result = suites.get_all_baselines("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


class TestGetVariantCsv:
    """Tests for get_variant_csv function."""

    def test_get_variant_csv_success(self, db_session, full_test_hierarchy, actor):
        """Test getting variant CSV for a suite."""
        suite_id = full_test_hierarchy["suite"].id

        result = suites.get_variant_csv(suite_id, actor, db_session=db_session)

        # Should return a Response object
        from fastapi.responses import Response
        assert isinstance(result, Response)
        assert result.media_type == "text/csv"

    def test_get_variant_csv_not_found(self, db_session, actor):
        """Test getting variant CSV for non-existent suite."""
        result = suites.get_variant_csv("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)
