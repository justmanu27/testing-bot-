"""
Redis client for caching and state management.
Replaces DynamoDB for:
- Execution concurrency tracking
- Analytics result caching
- Environment status tracking
"""
import json
from typing import Any, Optional

import redis

from src.settings import logger, settings


class RedisClient:
    """Redis client wrapper for caching operations."""
    
    _instance: Optional[redis.Redis] = None
    
    @classmethod
    def get_client(cls) -> redis.Redis:
        """Get or create Redis client singleton."""
        if cls._instance is None:
            redis_url = settings.redis_url or "redis://localhost:6379"
            cls._instance = redis.from_url(redis_url, decode_responses=True)
        return cls._instance
    
    @classmethod
    def close(cls):
        """Close Redis connection."""
        if cls._instance:
            cls._instance.close()
            cls._instance = None


def get_redis() -> redis.Redis:
    """Get Redis client instance."""
    return RedisClient.get_client()


# Concurrency tracking keys
def _concurrency_key(suite_run_id: str) -> str:
    return f"concurrency:{suite_run_id}"


def create_suite_run_concurrency(suite_run_id: str, concurrency_limit: int) -> bool:
    """Create concurrency tracking entry for a suite run."""
    try:
        client = get_redis()
        key = _concurrency_key(suite_run_id)
        data = {
            "suite_run_id": suite_run_id,
            "concurrency_limit": concurrency_limit,
            "active_count": 0,
        }
        # Set with 24 hour expiry
        client.setex(key, 86400, json.dumps(data))
        return True
    except Exception as e:
        logger.error(f"Failed to create suite run concurrency: {e}")
        return False


def delete_suite_run_concurrency(suite_run_id: str) -> bool:
    """Delete concurrency tracking entry for a suite run."""
    try:
        client = get_redis()
        client.delete(_concurrency_key(suite_run_id))
        return True
    except Exception as e:
        logger.error(f"Failed to delete suite run concurrency: {e}")
        return False


def get_suite_run_concurrency(suite_run_id: str) -> Optional[dict]:
    """Get concurrency tracking entry for a suite run."""
    try:
        client = get_redis()
        data = client.get(_concurrency_key(suite_run_id))
        if data:
            return json.loads(data)
        return None
    except Exception as e:
        logger.error(f"Failed to get suite run concurrency: {e}")
        return None


def increment_active_count(suite_run_id: str) -> bool:
    """Increment active count for a suite run."""
    try:
        client = get_redis()
        key = _concurrency_key(suite_run_id)
        data = client.get(key)
        if data:
            entry = json.loads(data)
            entry["active_count"] = entry.get("active_count", 0) + 1
            client.setex(key, 86400, json.dumps(entry))
            return True
        return False
    except Exception as e:
        logger.error(f"Failed to increment active count: {e}")
        return False


def decrement_active_count(suite_run_id: str) -> bool:
    """Decrement active count for a suite run."""
    try:
        client = get_redis()
        key = _concurrency_key(suite_run_id)
        data = client.get(key)
        if data:
            entry = json.loads(data)
            entry["active_count"] = max(0, entry.get("active_count", 0) - 1)
            client.setex(key, 86400, json.dumps(entry))
            return True
        return False
    except Exception as e:
        logger.error(f"Failed to decrement active count: {e}")
        return False


# Environment status keys
def _environment_status_key(environment_id: str) -> str:
    return f"env_status:{environment_id}"


def set_environment_status(environment_id: str, status: str, suite_run_id: Optional[str] = None) -> bool:
    """Set environment status in Redis."""
    try:
        client = get_redis()
        key = _environment_status_key(environment_id)
        data = {
            "environment_id": environment_id,
            "status": status,
            "suite_run_id": suite_run_id,
        }
        # Set with 1 hour expiry
        client.setex(key, 3600, json.dumps(data))
        return True
    except Exception as e:
        logger.error(f"Failed to set environment status: {e}")
        return False


def get_environment_status(environment_id: str) -> Optional[dict]:
    """Get environment status from Redis."""
    try:
        client = get_redis()
        data = client.get(_environment_status_key(environment_id))
        if data:
            return json.loads(data)
        return None
    except Exception as e:
        logger.error(f"Failed to get environment status: {e}")
        return None


def delete_environment_status(environment_id: str) -> bool:
    """Delete environment status from Redis."""
    try:
        client = get_redis()
        client.delete(_environment_status_key(environment_id))
        return True
    except Exception as e:
        logger.error(f"Failed to delete environment status: {e}")
        return False


# Analytics cache keys
def _analytics_cache_key(cache_type: str, cache_id: str) -> str:
    return f"analytics:{cache_type}:{cache_id}"


def get_cached_analytics(cache_type: str, cache_id: str) -> Optional[Any]:
    """Get cached analytics result from Redis."""
    try:
        client = get_redis()
        key = _analytics_cache_key(cache_type, cache_id)
        data = client.get(key)
        if data:
            return json.loads(data)
        return None
    except Exception as e:
        logger.error(f"Failed to get cached analytics: {e}")
        return None


def set_cached_analytics(cache_type: str, cache_id: str, result: Any, ttl_seconds: int = 3600) -> bool:
    """Set cached analytics result in Redis with TTL."""
    try:
        client = get_redis()
        key = _analytics_cache_key(cache_type, cache_id)
        client.setex(key, ttl_seconds, json.dumps(result))
        return True
    except Exception as e:
        logger.error(f"Failed to set cached analytics: {e}")
        return False
