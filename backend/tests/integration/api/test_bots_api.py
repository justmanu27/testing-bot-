"""
Integration tests for /v1/bots API endpoints.
"""

import pytest
from unittest.mock import patch, MagicMock

from httpx import AsyncClient
from sqlmodel import Session, SQLModel, create_engine

from src.models.db_schema import Bot, Environment, Suite
from src.models.enums import InteractionTypeEnum


# Create a test engine for integration tests
@pytest.fixture(scope="function")
def integration_engine():
    """Create an in-memory SQLite database engine for integration testing."""
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        echo=False,
    )
    SQLModel.metadata.create_all(engine)
    yield engine
    SQLModel.metadata.drop_all(engine)


@pytest.fixture(scope="function")
def integration_session(integration_engine):
    """Create a database session for integration testing."""
    with Session(integration_engine) as session:
        yield session


@pytest.fixture(scope="function")
def integration_app(integration_engine, fake_redis):
    """Create a test FastAPI application for integration testing."""
    with patch("src.db.engine", integration_engine):
        with patch("src.core.redis_client.RedisClient.get_client", return_value=fake_redis):
            with patch("src.core.redis_client.get_redis", return_value=fake_redis):
                from src.app import create_app

                app = create_app()
                yield app


@pytest.fixture(scope="function")
async def integration_client(integration_app) -> AsyncClient:
    """Create an async test client for integration testing."""
    from httpx import ASGITransport

    transport = ASGITransport(app=integration_app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


class TestBotsApiCreate:
    """Integration tests for POST /v1/bots."""

    @pytest.mark.asyncio
    async def test_create_bot_success(self, integration_client: AsyncClient):
        """Test creating a bot via API."""
        response = await integration_client.post(
            "/v1/bots",
            json={
                "name": "API Test Bot",
                "description": "Created via API test",
            },
        )

        assert response.status_code == 200
        data = response.json()
        assert data["name"] == "API Test Bot"
        assert data["description"] == "Created via API test"
        assert "id" in data

    @pytest.mark.asyncio
    async def test_create_bot_with_interaction_type(self, integration_client: AsyncClient):
        """Test creating a bot with specific interaction type."""
        response = await integration_client.post(
            "/v1/bots",
            json={
                "name": "Chat Bot",
                "interaction_type": "chat",
            },
        )

        assert response.status_code == 200
        data = response.json()
        assert data["name"] == "Chat Bot"
        assert data["interaction_type"] == "chat"

    @pytest.mark.asyncio
    async def test_create_bot_with_placeholder_children(self, integration_client: AsyncClient):
        """Test creating a bot with placeholder children."""
        response = await integration_client.post(
            "/v1/bots",
            json={
                "name": "Bot With Children",
                "generate_placeholder_children": True,
                "designation": "https://example.com/chat",
            },
        )

        assert response.status_code == 200
        data = response.json()
        assert data["name"] == "Bot With Children"

    @pytest.mark.asyncio
    async def test_create_bot_minimal(self, integration_client: AsyncClient):
        """Test creating a bot with minimal data."""
        response = await integration_client.post(
            "/v1/bots",
            json={"name": "Minimal Bot"},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["name"] == "Minimal Bot"


class TestBotsApiRead:
    """Integration tests for GET /v1/bots endpoints."""

    @pytest.mark.asyncio
    async def test_get_user_bots(self, integration_client: AsyncClient):
        """Test getting bots by user ID."""
        # First create a bot
        await integration_client.post(
            "/v1/bots",
            json={"name": "User Bot"},
        )

        response = await integration_client.get("/v1/users/test_user/bots")

        assert response.status_code == 200
        data = response.json()
        assert "data" in data
        assert "pagination" in data

    @pytest.mark.asyncio
    async def test_get_organization_bots(self, integration_client: AsyncClient):
        """Test getting bots by organization ID."""
        # First create a bot
        await integration_client.post(
            "/v1/bots",
            json={"name": "Org Bot"},
        )

        response = await integration_client.get("/v1/organizations/test_org/bots")

        assert response.status_code == 200
        data = response.json()
        assert "data" in data
        assert "pagination" in data

    @pytest.mark.asyncio
    async def test_get_bots_pagination(self, integration_client: AsyncClient):
        """Test bots pagination."""
        # Create multiple bots
        for i in range(5):
            await integration_client.post(
                "/v1/bots",
                json={"name": f"Bot {i}"},
            )

        response = await integration_client.get(
            "/v1/users/test_user/bots",
            params={"limit": 2, "page": 1},
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]) == 2
        assert data["pagination"]["total_items"] >= 5


class TestBotsApiUpdate:
    """Integration tests for PATCH /v1/bots/{bot_id}."""

    @pytest.mark.asyncio
    async def test_update_bot_name(self, integration_client: AsyncClient):
        """Test updating a bot's name."""
        # Create a bot first
        create_response = await integration_client.post(
            "/v1/bots",
            json={"name": "Original Name"},
        )
        bot_id = create_response.json()["id"]

        # Update the bot
        response = await integration_client.patch(
            f"/v1/bots/{bot_id}",
            json={"name": "Updated Name"},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["name"] == "Updated Name"

    @pytest.mark.asyncio
    async def test_update_bot_description(self, integration_client: AsyncClient):
        """Test updating a bot's description."""
        # Create a bot first
        create_response = await integration_client.post(
            "/v1/bots",
            json={"name": "Test Bot"},
        )
        bot_id = create_response.json()["id"]

        # Update the bot
        response = await integration_client.patch(
            f"/v1/bots/{bot_id}",
            json={"description": "New description"},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["description"] == "New description"

    @pytest.mark.asyncio
    async def test_update_bot_not_found(self, integration_client: AsyncClient):
        """Test updating a non-existent bot."""
        response = await integration_client.patch(
            "/v1/bots/non_existent_id",
            json={"name": "New Name"},
        )

        assert response.status_code == 404


class TestBotsApiDelete:
    """Integration tests for DELETE /v1/bots/{bot_id}."""

    @pytest.mark.asyncio
    async def test_delete_bot_success(self, integration_client: AsyncClient):
        """Test deleting a bot."""
        # Create a bot first
        create_response = await integration_client.post(
            "/v1/bots",
            json={"name": "Bot to Delete"},
        )
        bot_id = create_response.json()["id"]

        # Delete the bot
        response = await integration_client.delete(f"/v1/bots/{bot_id}")

        assert response.status_code == 200
        assert response.json()["status"] == "OK"

        # Verify bot is gone
        get_response = await integration_client.get(f"/v1/users/test/bots")
        bots = get_response.json()["data"]
        assert not any(b["id"] == bot_id for b in bots)

    @pytest.mark.asyncio
    async def test_delete_bot_not_found(self, integration_client: AsyncClient):
        """Test deleting a non-existent bot."""
        response = await integration_client.delete("/v1/bots/non_existent_id")

        assert response.status_code == 404


class TestBotsApiSuites:
    """Integration tests for /v1/bots/{bot_id}/suites endpoints."""

    @pytest.mark.asyncio
    async def test_get_bot_suites(self, integration_client: AsyncClient):
        """Test getting suites for a bot."""
        # Create a bot with placeholder children
        create_response = await integration_client.post(
            "/v1/bots",
            json={
                "name": "Bot With Suite",
                "generate_placeholder_children": True,
            },
        )
        bot_id = create_response.json()["id"]

        # Get suites
        response = await integration_client.get(f"/v1/bots/{bot_id}/suites")

        assert response.status_code == 200
        data = response.json()
        assert "data" in data
        assert len(data["data"]) >= 1

    @pytest.mark.asyncio
    async def test_get_bot_suites_not_found(self, integration_client: AsyncClient):
        """Test getting suites for non-existent bot."""
        response = await integration_client.get("/v1/bots/non_existent_id/suites")

        assert response.status_code == 404


class TestBotsApiEnvironments:
    """Integration tests for /v1/bots/{bot_id}/environments endpoints."""

    @pytest.mark.asyncio
    async def test_get_bot_environments(self, integration_client: AsyncClient):
        """Test getting environments for a bot."""
        # Create a bot with placeholder children
        create_response = await integration_client.post(
            "/v1/bots",
            json={
                "name": "Bot With Environment",
                "generate_placeholder_children": True,
            },
        )
        bot_id = create_response.json()["id"]

        # Get environments
        response = await integration_client.get(f"/v1/bots/{bot_id}/environments")

        assert response.status_code == 200
        data = response.json()
        assert "data" in data
        assert len(data["data"]) >= 1

    @pytest.mark.asyncio
    async def test_get_bot_environments_not_found(self, integration_client: AsyncClient):
        """Test getting environments for non-existent bot."""
        response = await integration_client.get("/v1/bots/non_existent_id/environments")

        assert response.status_code == 404


class TestBotsApiSuspendResume:
    """Integration tests for suspend/resume bot endpoints."""

    @pytest.mark.asyncio
    async def test_suspend_bot(self, integration_client: AsyncClient):
        """Test suspending a bot."""
        # Create a bot with environment
        create_response = await integration_client.post(
            "/v1/bots",
            json={
                "name": "Bot to Suspend",
                "generate_placeholder_children": True,
            },
        )
        bot_id = create_response.json()["id"]

        # Suspend the bot
        response = await integration_client.post(f"/v1/bots/{bot_id}/suspend")

        assert response.status_code == 200

    @pytest.mark.asyncio
    async def test_resume_bot(self, integration_client: AsyncClient):
        """Test resuming a bot."""
        # Create and suspend a bot
        create_response = await integration_client.post(
            "/v1/bots",
            json={
                "name": "Bot to Resume",
                "generate_placeholder_children": True,
            },
        )
        bot_id = create_response.json()["id"]
        await integration_client.post(f"/v1/bots/{bot_id}/suspend")

        # Resume the bot
        response = await integration_client.post(f"/v1/bots/{bot_id}/resume")

        assert response.status_code == 200


class TestBotsApiTransfer:
    """Integration tests for bot transfer endpoints."""

    @pytest.mark.asyncio
    async def test_get_transfer_bots(self, integration_client: AsyncClient):
        """Test getting transfer bots list."""
        # Create a bot
        await integration_client.post(
            "/v1/bots",
            json={"name": "Transfer Bot"},
        )

        response = await integration_client.get("/v1/bots/transfer/all")

        assert response.status_code == 200
        data = response.json()
        assert "personal" in data
        assert "organization" in data

    @pytest.mark.asyncio
    async def test_transfer_bot(self, integration_client: AsyncClient):
        """Test transferring a bot."""
        # Create a bot
        create_response = await integration_client.post(
            "/v1/bots",
            json={"name": "Bot to Transfer"},
        )
        bot_id = create_response.json()["id"]

        response = await integration_client.post(
            "/v1/bots/transfer",
            json={
                "id": bot_id,
                "organization_id": "new_org_id",
            },
        )

        assert response.status_code == 200


class TestBotsApiGenerationEligibility:
    """Integration tests for generation eligibility endpoint."""

    @pytest.mark.asyncio
    async def test_check_generation_eligibility(self, integration_client: AsyncClient):
        """Test checking generation eligibility."""
        # Create a bot
        create_response = await integration_client.post(
            "/v1/bots",
            json={"name": "Eligibility Bot"},
        )
        bot_id = create_response.json()["id"]

        response = await integration_client.get(f"/v1/bots/{bot_id}/generation/eligible")

        assert response.status_code == 200
        data = response.json()
        assert "eligible" in data

    @pytest.mark.asyncio
    async def test_check_generation_eligibility_not_found(self, integration_client: AsyncClient):
        """Test checking eligibility for non-existent bot."""
        response = await integration_client.get("/v1/bots/non_existent_id/generation/eligible")

        assert response.status_code == 404


class TestBotsApiCopy:
    """Integration tests for bot copy endpoint."""

    @pytest.mark.asyncio
    async def test_copy_bot(self, integration_client: AsyncClient):
        """Test copying a bot."""
        # Create a bot
        create_response = await integration_client.post(
            "/v1/bots",
            json={"name": "Bot to Copy"},
        )
        bot_id = create_response.json()["id"]

        response = await integration_client.post(f"/v1/bots/{bot_id}/copy")

        assert response.status_code == 200
        data = response.json()
        assert data["id"] != bot_id
        assert "Copy" in data["name"]
