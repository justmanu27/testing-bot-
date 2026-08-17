"""
Job queue for distributing evaluation work to puppeteer workers.
Uses BullMQ which is compatible with both Python and Node.js workers.
"""

import json
from typing import List

from bullmq import Queue

from src.settings import logger, settings

# Queue name - must match the worker
EVALUATION_QUEUE_NAME = "evaluations"

# Queue singleton
_queue: Queue | None = None


def get_queue() -> Queue:
    """Get or create the BullMQ queue instance."""
    global _queue
    if _queue is None:
        redis_url = settings.redis_url or "redis://localhost:6379"
        # Parse redis URL to get host and port
        # Format: redis://host:port or redis://localhost:6379
        if redis_url.startswith("redis://"):
            redis_url = redis_url[8:]  # Remove "redis://"

        host_port = redis_url.split(":")
        host = host_port[0] if host_port else "localhost"
        port = int(host_port[1]) if len(host_port) > 1 else 6379

        _queue = Queue(
            EVALUATION_QUEUE_NAME,
            {
                "connection": {
                    "host": host,
                    "port": port,
                }
            },
        )
    return _queue


async def close_queue() -> None:
    """Close the queue connection."""
    global _queue
    if _queue is not None:
        await _queue.close()
        _queue = None


async def add_evaluation_jobs(events: List[dict], max_concurrency: int) -> int:
    """
    Add evaluation jobs to the queue.

    Args:
        events: List of evaluation event dictionaries
        max_concurrency: Maximum concurrent evaluations for this suite run

    Returns:
        Number of jobs added
    """
    logger.info(f"Starting to add {len(events)} evaluation jobs to queue...")
    queue = get_queue()
    logger.info(f"Queue obtained: {EVALUATION_QUEUE_NAME}")
    jobs_added = 0

    for event in events:
        try:
            job_id = f"{event['variant_run_id']}_{event.get('iteration_number', 0)}"
            logger.debug(f"Adding job {job_id} to queue...")

            await queue.add(
                "evaluation",  # Job name
                event,  # Job data
                {
                    "jobId": job_id,
                    "removeOnComplete": True,
                    "removeOnFail": 100,  # Keep last 100 failed jobs for debugging
                    "attempts": 3,  # Retry up to 3 times on failure
                    "backoff": {
                        "type": "exponential",
                        "delay": 5000,  # Start with 5 second delay
                    },
                },
            )
            jobs_added += 1
            logger.debug(f"Successfully added job {job_id}")

        except Exception as e:
            logger.error(f"Failed to add job {job_id} to queue: {e}")
            continue

    logger.info(f"Successfully added {jobs_added}/{len(events)} evaluation jobs to queue '{EVALUATION_QUEUE_NAME}'")
    return jobs_added


def add_evaluation_jobs_sync(events: List[dict], max_concurrency: int) -> int:
    """
    Synchronous wrapper for adding evaluation jobs.
    Used when called from non-async context (including from within an already-running event loop).

    This function runs the async queue operations in a separate thread with its own event loop
    to avoid conflicts with FastAPI's main event loop.
    """
    import asyncio
    import concurrent.futures

    def run_in_new_loop():
        """Run the async function in a new event loop in this thread."""
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        try:
            return loop.run_until_complete(add_evaluation_jobs(events, max_concurrency))
        finally:
            loop.close()

    # Run in a thread pool to avoid blocking and to get a fresh event loop
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(run_in_new_loop)
        return future.result(timeout=30)  # 30 second timeout for queue operations
