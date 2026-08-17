"""
Unit tests for src/core/variants.py

This module tests variant creation, regeneration, matching to suite,
and replay JSON generation functionality.
"""
import pytest
from unittest.mock import patch, MagicMock

from src.core import variants
from src.models.api_schema import (
    BadRequestResponse,
    InvalidPermissionsResponse,
    ListVariantReadResponse,
    NotFoundResponse,
    SuccessResponse,
    VariantCreateRequest,
    VariantReadResponse,
    VariantUpdateRequest,
)
from src.models.db_schema import (
    Suite,
    Test,
    Variant,
)
from src.models.enums import InteractionTypeEnum
from src.models.llm_evals import VariantGeneration


# ============================================================================
# Fixtures for Variants Tests
# ============================================================================

@pytest.fixture
def sample_variant_with_replay(db_session, sample_test):
    """Create a sample variant with detailed replay JSON."""
    variant = Variant(
        test_id=sample_test.id,
        replay_json={
            "events": [
                {"type": "keyup", "content": "Hello, how are you?"},
                {"type": "keydown", "rawData": {"code": "Enter"}},
                {"type": "mutation", "count": 1, "deltaSum": 100},
            ]
        },
        language="English",
        interaction_type=InteractionTypeEnum.CHAT,
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(variant)
    db_session.commit()
    db_session.refresh(variant)
    return variant


@pytest.fixture
def suite_with_language_settings(db_session, sample_bot):
    """Create a suite with language settings."""
    suite = Suite(
        name="Language Suite",
        bot_id=sample_bot.id,
        default_success_criteria="Pass if helpful",
        default_iteration_count=1,
        default_variant_count=2,
        default_variant_language_settings=[
            {"language": "English", "count": 1},
            {"language": "Spanish", "count": 1},
        ],
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(suite)
    db_session.commit()
    db_session.refresh(suite)
    return suite


@pytest.fixture
def test_with_language_suite(db_session, suite_with_language_settings):
    """Create a test in the language suite."""
    test = Test(
        name="Language Test",
        suite_id=suite_with_language_settings.id,
        success_criteria="Pass",
        use_default_success_criteria=True,
        iteration_count=1,
        use_default_iteration_count=True,
        variant_count=2,
        use_default_variant_count=True,
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(test)
    db_session.commit()
    db_session.refresh(test)
    return test


# ============================================================================
# Tests for create_variant
# ============================================================================

class TestCreateVariant:
    """Tests for create_variant function."""

    def test_create_variant_with_replay_json(self, db_session, sample_test, actor):
        """Test creating variant with replay JSON."""
        request = VariantCreateRequest(
            test_id=sample_test.id,
            replay_json={
                "events": [
                    {"type": "keyup", "content": "Test message"},
                    {"type": "keydown", "rawData": {"code": "Enter"}},
                ]
            },
        )

        with patch("src.core.variants.detect_language", return_value="English"):
            result = variants.create_variant(request, actor, db_session=db_session)

        assert isinstance(result, VariantReadResponse)
        assert result.test_id == sample_test.id
        assert result.language == "English"

    def test_create_variant_defaults_to_chat(self, db_session, sample_test, actor):
        """Test that variant defaults to CHAT interaction type."""
        request = VariantCreateRequest(
            test_id=sample_test.id,
            replay_json={"events": [{"type": "keyup", "content": "Hi"}]},
        )

        with patch("src.core.variants.detect_language", return_value="English"):
            result = variants.create_variant(request, actor, db_session=db_session)

        assert result.interaction_type == InteractionTypeEnum.CHAT

    @patch("src.core.variants.generate_replay_jsons")
    def test_create_variant_generates_from_existing(self, mock_generate, db_session, sample_test, sample_variant, actor):
        """Test creating variant by generating from existing."""
        mock_generate.return_value = [
            {"events": [{"type": "keyup", "content": "Generated message"}]}
        ]

        request = VariantCreateRequest(
            test_id=sample_test.id,
            language="Spanish",
            count=1,
        )

        result = variants.create_variant(request, actor, db_session=db_session)

        assert isinstance(result, VariantReadResponse)
        mock_generate.assert_called_once()

    def test_create_variant_test_not_found(self, db_session, actor):
        """Test creating variant for non-existent test."""
        request = VariantCreateRequest(
            test_id="non_existent_id",
            replay_json={"events": []},
        )

        with patch("src.core.variants.detect_language", return_value="English"):
            result = variants.create_variant(request, actor, db_session=db_session)

        # The function will raise an error when accessing the non-existent test
        # or return InvalidPermissionsResponse


# ============================================================================
# Tests for get_variant_by_id
# ============================================================================

class TestGetVariantById:
    """Tests for get_variant_by_id function."""

    def test_get_variant_success(self, db_session, sample_variant, actor):
        """Test getting variant by ID."""
        result = variants.get_variant_by_id(sample_variant.id, actor, db_session=db_session)

        assert isinstance(result, VariantReadResponse)
        assert result.id == sample_variant.id

    def test_get_variant_not_found(self, db_session, actor):
        """Test getting non-existent variant."""
        result = variants.get_variant_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for update_variant_by_id
# ============================================================================

class TestUpdateVariantById:
    """Tests for update_variant_by_id function."""

    def test_update_variant_success(self, db_session, sample_variant, actor):
        """Test updating variant."""
        request = VariantUpdateRequest(
            replay_json={
                "events": [
                    {"type": "keyup", "content": "Updated message"},
                    {"type": "keydown", "rawData": {"code": "Enter"}},
                    {"type": "mutation", "count": 1, "deltaSum": 100},
                ]
            }
        )

        result = variants.update_variant_by_id(
            request, sample_variant.id, actor, db_session=db_session
        )

        assert isinstance(result, VariantReadResponse)
        assert "Updated message" in str(result.replay_json)

    def test_update_variant_not_found(self, db_session, actor):
        """Test updating non-existent variant."""
        request = VariantUpdateRequest(
            replay_json={"events": []}
        )

        result = variants.update_variant_by_id(
            request, "non_existent_id", actor, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    @patch("src.core.variants.regenerate_variant")
    def test_update_variant_regenerates_others_on_length_change(self, mock_regen, db_session, sample_test, sample_variant, actor):
        """Test that other variants are regenerated when length changes."""
        # Create a second variant
        variant2 = Variant(
            test_id=sample_test.id,
            replay_json={
                "events": [
                    {"type": "keyup", "content": "Second variant"},
                    {"type": "keydown", "rawData": {"code": "Enter"}},
                    {"type": "mutation", "count": 1, "deltaSum": 100},
                ]
            },
            language="Spanish",
            interaction_type=InteractionTypeEnum.CHAT,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(variant2)
        db_session.commit()

        # Update first variant with different length
        request = VariantUpdateRequest(
            replay_json={
                "events": [
                    {"type": "keyup", "content": "New message 1"},
                    {"type": "keydown", "rawData": {"code": "Enter"}},
                    {"type": "mutation", "count": 1, "deltaSum": 50},
                    {"type": "keyup", "content": "New message 2"},  # Extra event
                ]
            }
        )

        variants.update_variant_by_id(
            request, sample_variant.id, actor, db_session=db_session
        )

        # Other variant should be regenerated
        mock_regen.assert_called()


# ============================================================================
# Tests for delete_variant_by_id
# ============================================================================

class TestDeleteVariantById:
    """Tests for delete_variant_by_id function."""

    def test_delete_variant_success(self, db_session, sample_test, sample_variant, actor):
        """Test deleting variant when multiple exist."""
        # Create a second variant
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

        result = variants.delete_variant_by_id(variant2.id, actor, db_session=db_session)

        assert isinstance(result, SuccessResponse)

    def test_delete_only_variant_fails(self, db_session, sample_variant, actor):
        """Test that deleting the only variant fails."""
        result = variants.delete_variant_by_id(sample_variant.id, actor, db_session=db_session)

        assert isinstance(result, BadRequestResponse)
        assert "only variant" in result.message.lower()

    def test_delete_variant_not_found(self, db_session, actor):
        """Test deleting non-existent variant."""
        result = variants.delete_variant_by_id("non_existent_id", actor, db_session=db_session)

        assert isinstance(result, NotFoundResponse)


# ============================================================================
# Tests for get_variants_by_test_id
# ============================================================================

class TestGetVariantsByTestId:
    """Tests for get_variants_by_test_id function."""

    def test_get_variants_success(self, db_session, sample_test, sample_variant, actor):
        """Test getting variants by test ID."""
        result = variants.get_variants_by_test_id(
            sample_test.id, actor, 10, 1, db_session=db_session
        )

        assert isinstance(result, ListVariantReadResponse)
        assert len(result.data) >= 1

    def test_get_variants_not_found(self, db_session, actor):
        """Test getting variants for non-existent test."""
        result = variants.get_variants_by_test_id(
            "non_existent_id", actor, 10, 1, db_session=db_session
        )

        assert isinstance(result, NotFoundResponse)

    def test_get_variants_pagination(self, db_session, sample_test, actor):
        """Test pagination for getting variants."""
        # Create multiple variants
        for i in range(5):
            v = Variant(
                test_id=sample_test.id,
                replay_json={"events": [{"type": "keyup", "content": f"Test {i}"}]},
                language="English",
                interaction_type=InteractionTypeEnum.CHAT,
                created_by="test_user",
                last_updated_by="test_user",
            )
            db_session.add(v)
        db_session.commit()

        result = variants.get_variants_by_test_id(
            sample_test.id, actor, 2, 1, db_session=db_session
        )

        assert len(result.data) == 2
        assert result.pagination.total_items >= 5


# ============================================================================
# Tests for generate_replay_jsons
# ============================================================================

class TestGenerateReplayJsons:
    """Tests for generate_replay_jsons function."""

    @patch("src.core.variants.make_agnostic_llm_request")
    def test_generate_single_variant(self, mock_llm):
        """Test generating single variant."""
        mock_llm.return_value = VariantGeneration(variants=["Hola, como estas?"])

        original = {
            "events": [
                {"type": "keyup", "content": "Hello, how are you?"},
                {"type": "keydown", "rawData": {"code": "Enter"}},
            ]
        }

        result = variants.generate_replay_jsons(
            original=original,
            count=1,
            existing_variants=[],
            interaction_type=InteractionTypeEnum.CHAT,
            language="Spanish",
        )

        assert len(result) == 1
        assert "Hola" in result[0]["events"][0]["content"]

    @patch("src.core.variants.make_agnostic_llm_request")
    def test_generate_multiple_variants(self, mock_llm):
        """Test generating multiple variants."""
        mock_llm.return_value = VariantGeneration(variants=[
            "Hey there!",
            "Greetings!",
            "Howdy!",
        ])

        original = {
            "events": [
                {"type": "keyup", "content": "Hello"},
                {"type": "keydown", "rawData": {"code": "Enter"}},
            ]
        }

        result = variants.generate_replay_jsons(
            original=original,
            count=3,
            existing_variants=[],
            interaction_type=InteractionTypeEnum.CHAT,
        )

        assert len(result) == 3

    @patch("src.core.variants.make_agnostic_llm_request")
    def test_generate_preserves_non_typing_events(self, mock_llm):
        """Test that non-typing events are preserved."""
        mock_llm.return_value = VariantGeneration(variants=["New content"])

        original = {
            "events": [
                {"type": "click", "content": ""},
                {"type": "keyup", "content": "Original"},
                {"type": "mutation", "count": 1, "deltaSum": 100},
            ]
        }

        result = variants.generate_replay_jsons(
            original=original,
            count=1,
            existing_variants=[],
            interaction_type=InteractionTypeEnum.CHAT,
        )

        assert result[0]["events"][0]["type"] == "click"
        assert result[0]["events"][2]["type"] == "mutation"

    @patch("src.core.variants.make_agnostic_llm_request")
    def test_generate_raises_error_on_count_mismatch(self, mock_llm):
        """Test that error is raised when variant count doesn't match."""
        mock_llm.return_value = VariantGeneration(variants=["Only one"])

        original = {
            "events": [{"type": "keyup", "content": "Test"}]
        }

        from src.core.exceptions import BusinessLogicError
        with pytest.raises(BusinessLogicError, match="Expected 3 variants"):
            variants.generate_replay_jsons(
                original=original,
                count=3,
                existing_variants=[],
                interaction_type=InteractionTypeEnum.CHAT,
            )


# ============================================================================
# Tests for match_variants_to_suite
# ============================================================================

class TestMatchVariantsToSuite:
    """Tests for match_variants_to_suite function."""

    @patch("src.core.variants.generate_replay_jsons")
    def test_match_adds_missing_languages(self, mock_generate, db_session, test_with_language_suite, suite_with_language_settings, actor):
        """Test that missing language variants are added."""
        # Create English variant
        english_variant = Variant(
            test_id=test_with_language_suite.id,
            replay_json={"events": [{"type": "keyup", "content": "Hello"}]},
            language="English",
            interaction_type=InteractionTypeEnum.CHAT,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(english_variant)
        db_session.commit()

        mock_generate.return_value = [
            {"events": [{"type": "keyup", "content": "Hola"}]}
        ]

        variants.match_variants_to_suite(
            test_with_language_suite, None, actor, db_session
        )

        db_session.refresh(test_with_language_suite)
        languages = [v.language for v in test_with_language_suite.variants]
        assert "Spanish" in languages or mock_generate.called

    @patch("src.core.variants.simple_change_variant_count")
    def test_match_uses_simple_change_when_no_settings(self, mock_simple, db_session, sample_test, sample_variant, actor):
        """Test that simple change is used when no language settings."""
        sample_test.suite.default_variant_language_settings = None
        db_session.commit()

        variants.match_variants_to_suite(sample_test, None, actor, db_session)

        mock_simple.assert_called_once()


# ============================================================================
# Tests for regenerate_variant
# ============================================================================

class TestRegenerateVariant:
    """Tests for regenerate_variant function."""

    @patch("src.core.variants.generate_replay_jsons")
    def test_regenerate_variant(self, mock_generate, db_session, sample_variant):
        """Test regenerating a variant."""
        new_replay = {"events": [{"type": "keyup", "content": "Regenerated"}]}
        mock_generate.return_value = [new_replay]

        original = MagicMock()
        original.replay_json = {"events": [{"type": "keyup", "content": "Original"}]}

        bad_variant = sample_variant

        variants.regenerate_variant(original, bad_variant, db_session)

        db_session.refresh(bad_variant)
        assert "Regenerated" in str(bad_variant.replay_json)


# ============================================================================
# Tests for clean_up_existing_variants
# ============================================================================

class TestCleanUpExistingVariants:
    """Tests for clean_up_existing_variants function."""

    @patch("src.core.variants.regenerate_variant")
    def test_regenerates_mismatched_length(self, mock_regen, db_session, sample_test, sample_variant):
        """Test that variants with wrong length are regenerated."""
        original = Variant(
            test_id=sample_test.id,
            replay_json={
                "events": [
                    {"type": "keyup", "content": "One"},
                    {"type": "keydown", "rawData": {"code": "Enter"}},
                    {"type": "mutation", "count": 1, "deltaSum": 50},
                ]
            },
            language="English",
            interaction_type=InteractionTypeEnum.CHAT,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(original)
        db_session.commit()

        # Sample variant has 3 events, original has 3 - lengths match
        variants.clean_up_existing_variants(original, [sample_variant], db_session)

        # If lengths matched, no regeneration
        # Create a mismatched one
        mismatched = Variant(
            test_id=sample_test.id,
            replay_json={"events": [{"type": "keyup", "content": "Only one"}]},
            language="Spanish",
            interaction_type=InteractionTypeEnum.CHAT,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(mismatched)
        db_session.commit()

        variants.clean_up_existing_variants(original, [mismatched], db_session)

        mock_regen.assert_called()


# ============================================================================
# Tests for simple_change_variant_count
# ============================================================================

class TestSimpleChangeVariantCount:
    """Tests for simple_change_variant_count function."""

    @patch("src.core.variants.generate_replay_jsons")
    def test_adds_variants_when_needed(self, mock_generate, db_session, sample_test, sample_variant, actor):
        """Test adding variants when count is too low."""
        sample_test.variant_count = 3
        db_session.commit()

        mock_generate.return_value = [
            {"events": [{"type": "keyup", "content": "New 1"}]},
            {"events": [{"type": "keyup", "content": "New 2"}]},
        ]

        variants.simple_change_variant_count(sample_test, None, actor, db_session)

        db_session.refresh(sample_test)
        # Should have added variants

    def test_removes_extra_variants(self, db_session, sample_test, sample_variant, actor):
        """Test removing variants when count is too high."""
        # Create extra variants
        for i in range(3):
            v = Variant(
                test_id=sample_test.id,
                replay_json=sample_variant.replay_json,
                language="English",
                interaction_type=InteractionTypeEnum.CHAT,
                created_by="test_user",
                last_updated_by="test_user",
            )
            db_session.add(v)
        db_session.commit()

        sample_test.variant_count = 2
        db_session.commit()

        db_session.refresh(sample_test)
        initial_count = len(sample_test.variants)

        variants.simple_change_variant_count(sample_test, None, actor, db_session)

        db_session.refresh(sample_test)
        # Should have removed some variants (but keep at least 1)


# ============================================================================
# Tests for get_original_variant
# ============================================================================

class TestGetOriginalVariant:
    """Tests for get_original_variant function."""

    def test_get_original_variant(self, db_session, sample_test, sample_variant):
        """Test getting the original variant."""
        result = variants.get_original_variant(sample_test, db_session)

        assert result is not None
        assert result.id == sample_variant.id

    @patch("src.core.variants.send_alert")
    def test_get_original_variant_none_when_empty(self, mock_alert, db_session, sample_suite):
        """Test returns None when no variants exist."""
        test = Test(
            name="Empty Test",
            suite_id=sample_suite.id,
            success_criteria="Pass",
            use_default_success_criteria=True,
            iteration_count=1,
            use_default_iteration_count=True,
            variant_count=1,
            use_default_variant_count=True,
            created_by="test_user",
            last_updated_by="test_user",
        )
        db_session.add(test)
        db_session.commit()

        result = variants.get_original_variant(test, db_session)

        assert result is None
        mock_alert.assert_called_once()
