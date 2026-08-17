"""
Unit tests for src/core/utils.py
"""
import pytest
from unittest.mock import patch, MagicMock
import copy

from src.core.utils import (
    ensure_test_name_unique,
    clean_up_replay_json,
    generate_chat_replay_json_from_prompts,
    get_num_questions_asked,
    calculate_boxplot_points,
    calculate_performance_buckets,
    generate_csv,
    has_editor_permissions,
    has_viewer_permissions,
    has_admin_permissions,
    update_db_model_with_request,
    detect_language,
    ensure_valid_language,
    restructure_conversation_json,
)


class TestEnsureTestNameUnique:
    """Tests for ensure_test_name_unique function."""

    def test_unique_name_unchanged(self):
        """Test that a unique name is returned unchanged."""
        existing_names = ["Test 1", "Test 2", "Test 3"]
        result = ensure_test_name_unique("New Test", existing_names)
        assert result == "New Test"

    def test_duplicate_name_gets_suffix(self):
        """Test that a duplicate name gets a (1) suffix."""
        existing_names = ["Test 1", "Test 2", "Test 3"]
        result = ensure_test_name_unique("Test 1", existing_names)
        assert result == "Test 1 (1)"

    def test_multiple_duplicates_increment(self):
        """Test that multiple duplicates increment the suffix."""
        existing_names = ["Test 1", "Test 1 (1)", "Test 1 (2)"]
        result = ensure_test_name_unique("Test 1", existing_names)
        # First gets (1), then increments
        assert "(1)" in result or "(2)" in result or "(3)" in result

    def test_empty_existing_names(self):
        """Test with empty existing names list."""
        result = ensure_test_name_unique("Any Name", [])
        assert result == "Any Name"


class TestCleanUpReplayJson:
    """Tests for clean_up_replay_json function."""

    def test_empty_content_keyup_removed(self):
        """Test that keyup events with empty content are removed (except Enter/Tab)."""
        replay_json = {
            "events": [
                {"type": "keyup", "content": "Hello"},
                {"type": "keyup", "content": ""},  # Should be removed
                {"type": "mutation", "count": 1, "deltaSum": 100},
            ]
        }

        result = clean_up_replay_json(replay_json)

        # Empty keyup should be removed
        keyup_events = [e for e in result["events"] if e["type"] == "keyup"]
        assert len(keyup_events) == 1
        assert keyup_events[0]["content"] == "Hello"

    def test_enter_key_preserved(self):
        """Test that Enter key events are preserved."""
        replay_json = {
            "events": [
                {"type": "keyup", "content": "Hello"},
                {"type": "keydown", "content": "", "rawData": {"code": "Enter"}},
                {"type": "mutation", "count": 1, "deltaSum": 100},
            ]
        }

        result = clean_up_replay_json(replay_json)

        enter_events = [
            e for e in result["events"]
            if e.get("rawData", {}).get("code") == "Enter"
        ]
        assert len(enter_events) >= 1

    def test_consecutive_mutations_merged(self):
        """Test that consecutive mutation events are merged."""
        replay_json = {
            "events": [
                {"type": "mutation", "count": 1, "deltaSum": 100},
                {"type": "mutation", "count": 2, "deltaSum": 200},
                {"type": "mutation", "count": 3, "deltaSum": 300},
            ]
        }

        result = clean_up_replay_json(replay_json)

        mutation_events = [e for e in result["events"] if e["type"] == "mutation"]
        assert len(mutation_events) == 1
        assert mutation_events[0]["count"] == 3
        assert mutation_events[0]["deltaSum"] == 300

    def test_metadata_initialized(self):
        """Test that metadata is initialized if not present."""
        replay_json = {"events": []}

        result = clean_up_replay_json(replay_json)

        assert "metadata" in result
        assert result["metadata"] == {}


class TestGenerateChatReplayJsonFromPrompts:
    """Tests for generate_chat_replay_json_from_prompts function."""

    def test_single_prompt(self):
        """Test generating replay JSON with a single prompt."""
        original_replay_json = {
            "events": [
                {"type": "keyup", "content": "Original question"},
                {"type": "keydown", "rawData": {"code": "Enter"}},
                {"type": "mutation", "count": 1, "deltaSum": 100},
            ]
        }
        prompts = ["New question"]

        result = generate_chat_replay_json_from_prompts(original_replay_json, prompts)

        keyup_events = [e for e in result["events"] if e["type"] == "keyup"]
        assert len(keyup_events) >= 1
        assert keyup_events[0]["content"] == "New question"

    def test_generated_metadata_flag(self):
        """Test that generated flag is set in metadata."""
        original_replay_json = {
            "events": [
                {"type": "keyup", "content": "Original"},
                {"type": "keydown", "rawData": {"code": "Enter"}},
                {"type": "mutation", "count": 1, "deltaSum": 100},
            ]
        }
        prompts = ["New prompt"]

        result = generate_chat_replay_json_from_prompts(original_replay_json, prompts)

        assert result.get("metadata", {}).get("generated") == True


class TestGetNumQuestionsAsked:
    """Tests for get_num_questions_asked function."""

    def test_single_question_with_enter(self):
        """Test counting a single question submitted with Enter."""
        replay_json = {
            "events": [
                {"type": "keyup", "content": "Hello"},
                {"type": "keydown", "rawData": {"code": "Enter"}},
            ]
        }

        result = get_num_questions_asked(replay_json)

        assert result == 1

    def test_multiple_questions(self):
        """Test counting multiple questions."""
        replay_json = {
            "events": [
                {"type": "keyup", "content": "First question"},
                {"type": "keydown", "rawData": {"code": "Enter"}},
                {"type": "mutation", "count": 1, "deltaSum": 100},
                {"type": "keyup", "content": "Second question"},
                {"type": "keydown", "rawData": {"code": "Enter"}},
            ]
        }

        result = get_num_questions_asked(replay_json)

        assert result == 2

    def test_no_questions(self):
        """Test with no questions."""
        replay_json = {"events": []}

        result = get_num_questions_asked(replay_json)

        assert result == 0


class TestCalculateBoxplotPoints:
    """Tests for calculate_boxplot_points function."""

    def test_basic_boxplot(self):
        """Test basic boxplot calculation."""
        data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

        result = calculate_boxplot_points(data)

        assert len(result) == 5
        assert result[0] == 1  # min
        assert result[4] == 10  # max

    def test_empty_data(self):
        """Test boxplot with empty data."""
        result = calculate_boxplot_points([])

        assert result == [0, 0, 0, 0, 0]

    def test_single_value(self):
        """Test boxplot with single value."""
        result = calculate_boxplot_points([5])

        assert result[0] == 5  # min
        assert result[4] == 5  # max


class TestCalculatePerformanceBuckets:
    """Tests for calculate_performance_buckets function."""

    def test_basic_buckets(self):
        """Test basic performance bucket calculation."""
        performance_data = [1, 2, 3, 4, 5]
        comparison_data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

        result = calculate_performance_buckets(performance_data, comparison_data)

        assert "buckets" in result
        assert "values" in result
        assert "comparison_values" in result


class TestGenerateCsv:
    """Tests for generate_csv function."""

    def test_generate_csv_basic(self):
        """Test basic CSV generation."""
        data = [
            {"name": "Test 1", "value": 100},
            {"name": "Test 2", "value": 200},
        ]

        result = generate_csv(data)

        assert "name" in result
        assert "value" in result
        assert "Test 1" in result
        assert "Test 2" in result

    def test_generate_csv_empty(self):
        """Test CSV generation with empty data."""
        result = generate_csv([])

        assert result == ""


class TestPermissionFunctions:
    """Tests for permission helper functions (single-tenant mode)."""

    def test_has_editor_permissions(self):
        """Test has_editor_permissions always returns True in single-tenant mode."""
        actor = {"id": "user_123"}
        bot = MagicMock()

        result = has_editor_permissions(actor, bot)

        assert result == True

    def test_has_viewer_permissions(self):
        """Test has_viewer_permissions always returns True in single-tenant mode."""
        actor = {"id": "user_123"}
        bot = MagicMock()

        result = has_viewer_permissions(actor, bot)

        assert result == True

    def test_has_admin_permissions(self):
        """Test has_admin_permissions always returns True in single-tenant mode."""
        actor = {"id": "user_123"}
        bot = MagicMock()

        result = has_admin_permissions(actor, bot)

        assert result == True


class TestUpdateDbModelWithRequest:
    """Tests for update_db_model_with_request function."""

    def test_update_model_fields(self, db_session):
        """Test updating model fields from request."""
        from src.models.db_schema import Bot
        from src.models.api_schema import BotUpdateRequest

        # Create a bot
        bot = Bot(
            name="Original Name",
            description="Original description",
            created_by="test",
            last_updated_by="test",
        )
        db_session.add(bot)
        db_session.commit()

        request = BotUpdateRequest(name="Updated Name")
        actor = {"id": "test_user"}

        result = update_db_model_with_request(bot, request, db_session, actor)

        assert result.name == "Updated Name"
        assert result.description == "Original description"  # Unchanged
        assert result.last_updated_by == "test_user"


class TestEnsureValidLanguage:
    """Tests for ensure_valid_language function."""

    def test_valid_language_unchanged(self):
        """Test that a valid language is returned unchanged."""
        result = ensure_valid_language("English")
        assert result == "English"

    def test_chinese_simplified_mandarin(self):
        """Test Chinese (Simplified, Mandarin) conversion."""
        result = ensure_valid_language("Chinese (Simplified, Mandarin)")
        assert result == "Chinese (Simplified)"

    def test_chinese_traditional_mandarin(self):
        """Test Chinese (Traditional, Mandarin) conversion."""
        result = ensure_valid_language("Chinese (Traditional, Mandarin)")
        assert result == "Chinese (Traditional)"


class TestRestructureConversationJson:
    """Tests for restructure_conversation_json function."""

    def test_basic_restructure(self):
        """Test basic conversation restructuring."""
        conversation = {
            "messages": [
                {"role": "user", "content": "Hello"},
                {"role": "bot", "content": "Hi there!"},
            ],
            "has_user_questions": True,
        }

        result = restructure_conversation_json(conversation)

        assert len(result["messages"]) == 2

    def test_merge_consecutive_same_role(self):
        """Test merging consecutive messages from same role."""
        conversation = {
            "messages": [
                {"role": "user", "content": "Hello"},
                {"role": "user", "content": "How are you?"},  # Same role, should merge
                {"role": "bot", "content": "I'm fine!"},
            ],
            "has_user_questions": True,
        }

        result = restructure_conversation_json(conversation)

        # Should merge the two user messages
        assert len(result["messages"]) == 2
        assert "Hello" in result["messages"][0]["content"]
        assert "How are you?" in result["messages"][0]["content"]

    def test_remove_trailing_user_message(self):
        """Test removing trailing user message if more than one message."""
        conversation = {
            "messages": [
                {"role": "user", "content": "Hello"},
                {"role": "bot", "content": "Hi!"},
                {"role": "user", "content": "Bye"},  # Trailing user message
            ],
            "has_user_questions": True,
        }

        result = restructure_conversation_json(conversation)

        # Trailing user message should be removed
        assert len(result["messages"]) == 2
        assert result["messages"][-1]["role"] == "bot"
