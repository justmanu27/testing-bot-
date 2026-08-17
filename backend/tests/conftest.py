"""
Pytest configuration and fixtures for bottest backend tests.

This conftest sets up a SQLite in-memory database for testing,
mocks Redis, and provides fixtures for test data factories.
"""
import os
import sys
from datetime import datetime, timezone
from typing import Generator
from unittest.mock import MagicMock, patch

# Set environment variables BEFORE any src imports
os.environ["DATABASE_URI"] = "sqlite:///:memory:"
os.environ["REDIS_URL"] = "redis://localhost:6379"
os.environ["ENVIRONMENT"] = "test"

# Add src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import fakeredis
import pytest
from httpx import ASGITransport, AsyncClient
from sqlmodel import Session, SQLModel, create_engine


# ============================================================================
# Database Fixtures
# ============================================================================

@pytest.fixture(scope="function")
def test_engine():
    """Create an in-memory SQLite database engine for testing."""
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        echo=False,
    )
    SQLModel.metadata.create_all(engine)
    yield engine
    SQLModel.metadata.drop_all(engine)


@pytest.fixture(scope="function")
def db_session(test_engine) -> Generator[Session, None, None]:
    """Create a database session for testing."""
    # Patch the engine in src.db for this session
    with patch("src.db.engine", test_engine):
        with Session(test_engine) as session:
            yield session


@pytest.fixture(scope="function")
def override_db_session(db_session):
    """Fixture that provides a function to override the database session."""
    def _override_session():
        return db_session
    return _override_session


# ============================================================================
# Redis Fixtures
# ============================================================================

@pytest.fixture(scope="function")
def fake_redis():
    """Create a fake Redis client for testing."""
    server = fakeredis.FakeServer()
    client = fakeredis.FakeRedis(server=server, decode_responses=True)
    yield client
    client.flushall()


@pytest.fixture(scope="function")
def mock_redis_client(fake_redis):
    """Patch the Redis client to use fakeredis."""
    with patch("src.core.redis_client.RedisClient.get_client", return_value=fake_redis):
        with patch("src.core.redis_client.get_redis", return_value=fake_redis):
            yield fake_redis


# ============================================================================
# LLM Mock Fixtures
# ============================================================================

@pytest.fixture(scope="function")
def mock_llm_response():
    """Create a mock LLM response factory."""
    def _create_response(response_model):
        """Creates a mock response for the given Pydantic model."""
        mock = MagicMock()
        mock.model_dump.return_value = {}
        return mock
    return _create_response


@pytest.fixture(scope="function")
def mock_openai_client():
    """Mock the OpenAI client."""
    with patch("src.core.utils.openai_client") as mock:
        mock.beta.chat.completions.parse = MagicMock()
        yield mock


@pytest.fixture(scope="function")
def mock_anthropic_client():
    """Mock the Anthropic client."""
    with patch("src.core.utils.anthropic_client") as mock:
        mock.messages.create = MagicMock()
        yield mock


@pytest.fixture(scope="function")
def mock_gemini_client():
    """Mock the Gemini client."""
    with patch("src.core.utils.gemini_client") as mock:
        mock.models.generate_content = MagicMock()
        yield mock


@pytest.fixture(scope="function")
def mock_all_llm_clients(mock_openai_client, mock_anthropic_client, mock_gemini_client):
    """Mock all LLM clients at once."""
    return {
        "openai": mock_openai_client,
        "anthropic": mock_anthropic_client,
        "gemini": mock_gemini_client,
    }


@pytest.fixture(scope="function")
def mock_make_agnostic_llm_request():
    """Mock the make_agnostic_llm_request function."""
    with patch("src.core.utils.make_agnostic_llm_request") as mock:
        yield mock


# ============================================================================
# FastAPI Test Client Fixtures
# ============================================================================

@pytest.fixture(scope="function")
def test_app(test_engine, mock_redis_client):
    """Create a test FastAPI application with test database."""
    with patch("src.db.engine", test_engine):
        from src.app import create_app
        app = create_app()
        yield app


@pytest.fixture(scope="function")
async def async_client(test_app) -> AsyncClient:
    """Create an async test client for API testing."""
    transport = ASGITransport(app=test_app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


# ============================================================================
# Sample Data Factories
# ============================================================================

@pytest.fixture(scope="function")
def actor():
    """Create a default test actor."""
    return {"id": "test_user_123", "org_id": "test_org_456"}


@pytest.fixture(scope="function")
def sample_bot_data():
    """Factory for creating sample bot data."""
    from src.models.enums import InteractionTypeEnum
    
    def _create_bot_data(
        name: str = "Test Bot",
        description: str = "A test bot for unit testing",
        interaction_type=None,
    ):
        if interaction_type is None:
            interaction_type = InteractionTypeEnum.CHAT
        return {
            "name": name,
            "description": description,
            "interaction_type": interaction_type,
        }
    return _create_bot_data


@pytest.fixture(scope="function")
def sample_bot(db_session, sample_bot_data):
    """Create a sample bot in the database."""
    from src.models.db_schema import Bot
    from src.models.enums import InteractionTypeEnum
    
    bot_data = sample_bot_data()
    bot = Bot(
        name=bot_data["name"],
        description=bot_data["description"],
        interaction_type=bot_data["interaction_type"],
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(bot)
    db_session.commit()
    db_session.refresh(bot)
    return bot


@pytest.fixture(scope="function")
def sample_environment_data(sample_bot):
    """Factory for creating sample environment data."""
    from src.models.enums import InteractionTypeEnum
    
    def _create_environment_data(
        name: str = "Test Environment",
        url: str = "https://example.com/chat",
        bot_id: str = None,
    ):
        return {
            "name": name,
            "url": url,
            "bot_id": bot_id or sample_bot.id,
            "interaction_type": InteractionTypeEnum.CHAT,
        }
    return _create_environment_data


@pytest.fixture(scope="function")
def sample_environment(db_session, sample_bot):
    """Create a sample environment in the database."""
    from src.models.db_schema import Environment
    from src.models.enums import InteractionTypeEnum
    
    environment = Environment(
        name="Test Environment",
        url="https://example.com/chat",
        bot_id=sample_bot.id,
        interaction_type=InteractionTypeEnum.CHAT,
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(environment)
    db_session.commit()
    db_session.refresh(environment)
    return environment


@pytest.fixture(scope="function")
def sample_suite_data(sample_bot):
    """Factory for creating sample suite data."""
    def _create_suite_data(
        name: str = "Test Suite",
        bot_id: str = None,
        default_success_criteria: str = None,
    ):
        return {
            "name": name,
            "bot_id": bot_id or sample_bot.id,
            "default_success_criteria": default_success_criteria or "Pass if the response is helpful.",
        }
    return _create_suite_data


@pytest.fixture(scope="function")
def sample_suite(db_session, sample_bot):
    """Create a sample suite in the database."""
    from src.models.db_schema import Suite
    from src.models.enums import SuiteStatusEnum
    
    suite = Suite(
        name="Test Suite",
        bot_id=sample_bot.id,
        default_success_criteria="Pass if the response is helpful.",
        default_iteration_count=1,
        default_variant_count=1,
        status=SuiteStatusEnum.READY,
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(suite)
    db_session.commit()
    db_session.refresh(suite)
    return suite


@pytest.fixture(scope="function")
def sample_test_data(sample_suite):
    """Factory for creating sample test data."""
    def _create_test_data(
        name: str = "Test Case",
        suite_id: str = None,
    ):
        return {
            "name": name,
            "suite_id": suite_id or sample_suite.id,
        }
    return _create_test_data


@pytest.fixture(scope="function")
def sample_test(db_session, sample_suite):
    """Create a sample test in the database."""
    from src.models.db_schema import Test
    
    test = Test(
        name="Test Case",
        suite_id=sample_suite.id,
        success_criteria="Pass if the response is helpful.",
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
    db_session.refresh(test)
    return test


@pytest.fixture(scope="function")
def sample_variant_data(sample_test):
    """Factory for creating sample variant data."""
    def _create_variant_data(
        test_id: str = None,
        replay_json: dict = None,
        language: str = "English",
    ):
        return {
            "test_id": test_id or sample_test.id,
            "replay_json": replay_json or {
                "events": [
                    {"type": "keyup", "content": "Hello, how are you?"},
                    {"type": "keydown", "rawData": {"code": "Enter"}},
                    {"type": "mutation", "count": 1, "deltaSum": 100},
                ]
            },
            "language": language,
        }
    return _create_variant_data


@pytest.fixture(scope="function")
def sample_variant(db_session, sample_test):
    """Create a sample variant in the database."""
    from src.models.db_schema import Variant
    from src.models.enums import InteractionTypeEnum
    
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


@pytest.fixture(scope="function")
def sample_baseline(db_session, sample_test):
    """Create a sample baseline in the database."""
    from src.models.db_schema import Baseline
    
    baseline = Baseline(
        name="Test Baseline",
        test_id=sample_test.id,
        html_blob="<div>Hello, I am doing well!</div>",
        conversation_json={
            "messages": [
                {"role": "user", "content": "Hello, how are you?"},
                {"role": "bot", "content": "Hello, I am doing well!"},
            ]
        },
        language="English",
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(baseline)
    db_session.commit()
    db_session.refresh(baseline)
    return baseline


# ============================================================================
# Full Test Hierarchy Fixture
# ============================================================================

@pytest.fixture(scope="function")
def full_test_hierarchy(db_session):
    """Create a complete test hierarchy: Bot -> Environment, Suite -> Test -> Variant, Baseline."""
    from src.models.db_schema import Bot, Environment, Suite, Test, Variant, Baseline
    from src.models.enums import InteractionTypeEnum, SuiteStatusEnum
    
    # Create Bot
    bot = Bot(
        name="Full Test Bot",
        description="Bot for full hierarchy testing",
        interaction_type=InteractionTypeEnum.CHAT,
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(bot)
    db_session.commit()
    db_session.refresh(bot)

    # Create Environment
    environment = Environment(
        name="Test Environment",
        url="https://example.com/chat",
        bot_id=bot.id,
        interaction_type=InteractionTypeEnum.CHAT,
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(environment)

    # Create Suite
    suite = Suite(
        name="Full Test Suite",
        bot_id=bot.id,
        default_success_criteria="Pass if the response is helpful.",
        default_iteration_count=1,
        default_variant_count=1,
        status=SuiteStatusEnum.READY,
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(suite)
    db_session.commit()
    db_session.refresh(suite)

    # Create Test
    test = Test(
        name="Full Test Case",
        suite_id=suite.id,
        success_criteria="Pass if the response is helpful.",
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
    db_session.refresh(test)

    # Create Variant
    variant = Variant(
        test_id=test.id,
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

    # Create Baseline
    baseline = Baseline(
        name="Test Baseline",
        test_id=test.id,
        html_blob="<div>Hello, I am doing well!</div>",
        conversation_json={
            "messages": [
                {"role": "user", "content": "Hello, how are you?"},
                {"role": "bot", "content": "Hello, I am doing well!"},
            ]
        },
        language="English",
        created_by="test_user",
        last_updated_by="test_user",
    )
    db_session.add(baseline)

    db_session.commit()
    db_session.refresh(environment)
    db_session.refresh(variant)
    db_session.refresh(baseline)

    return {
        "bot": bot,
        "environment": environment,
        "suite": suite,
        "test": test,
        "variant": variant,
        "baseline": baseline,
    }


# ============================================================================
# Utility Fixtures
# ============================================================================

@pytest.fixture
def mock_settings():
    """Mock the settings module."""
    with patch("src.settings.settings") as mock:
        mock.database_uri = "sqlite:///:memory:"
        mock.redis_url = "redis://localhost:6379"
        mock.openai_api_key = "test-openai-key"
        mock.anthropic_api_key = "test-anthropic-key"
        mock.gemini_api_key = "test-gemini-key"
        mock.storage_path = "./test_storage"
        mock.valid_origins = ["http://localhost:3000"]
        yield mock
