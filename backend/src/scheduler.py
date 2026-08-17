import asyncio
import logging
import signal
import sys
import time
from datetime import datetime, timezone

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.jobstores.memory import MemoryJobStore
from sqlmodel import Session, select

from src.db import engine
from src.models.db_schema import SuiteRunSchedule
from src.core.suite_runs import execute_suite_run
from src.models.api_schema import SuiteRunExecuteRequest
from src.settings import logger, settings

# Configure logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
scheduler_logger = logging.getLogger("scheduler")

# Reduce APScheduler verbosity - only log warnings and errors
logging.getLogger("apscheduler").setLevel(logging.WARNING)

# Global scheduler instance
scheduler: BackgroundScheduler = None
running = True


def parse_cron_expression(cron_expr: str, tz: str = "UTC") -> CronTrigger:
    """
    Parse a cron expression into an APScheduler CronTrigger.

    Supports both standard cron format (5 fields) and AWS EventBridge format.
    AWS format: cron(minute hour day-of-month month day-of-week year)
    Standard format: minute hour day-of-month month day-of-week
    """
    # Remove 'cron(' prefix and ')' suffix if present (AWS format)
    if cron_expr.startswith("cron(") and cron_expr.endswith(")"):
        cron_expr = cron_expr[5:-1]

    parts = cron_expr.split()

    # AWS cron has 6 fields (with year), standard has 5
    if len(parts) == 6:
        # AWS format: minute hour day-of-month month day-of-week year
        minute, hour, day, month, day_of_week, year = parts
    elif len(parts) == 5:
        # Standard format: minute hour day-of-month month day-of-week
        minute, hour, day, month, day_of_week = parts
        year = "*"
    else:
        raise ValueError(f"Invalid cron expression: {cron_expr}")

    # Convert AWS '?' to APScheduler '*'
    day = "*" if day == "?" else day
    day_of_week = "*" if day_of_week == "?" else day_of_week

    # Convert AWS day-of-week format (1-7, SUN-SAT) to APScheduler format (0-6, mon-sun)
    day_of_week_map = {
        "SUN": "sun",
        "MON": "mon",
        "TUE": "tue",
        "WED": "wed",
        "THU": "thu",
        "FRI": "fri",
        "SAT": "sat",
        "1": "sun",
        "2": "mon",
        "3": "tue",
        "4": "wed",
        "5": "thu",
        "6": "fri",
        "7": "sat",
    }
    if day_of_week.upper() in day_of_week_map:
        day_of_week = day_of_week_map[day_of_week.upper()]

    return CronTrigger(minute=minute, hour=hour, day=day, month=month, day_of_week=day_of_week, timezone=tz)


def execute_scheduled_suite_run(
    schedule_id: str, suite_id: str, environment_id: str, concurrency_limit: int, created_by: str
):
    """
    Execute a scheduled suite run.
    This is called by APScheduler when a schedule fires.
    """
    scheduler_logger.info(f"Executing scheduled suite run for schedule {schedule_id}")

    try:
        # Create the request
        request = SuiteRunExecuteRequest(
            suite_id=suite_id,
            environment_id=environment_id,
            schedule_id=schedule_id,
            initiation_type="Scheduled",
            concurrency_limit=concurrency_limit,
        )

        # Create actor from schedule creator
        actor = {"id": created_by}

        # Execute the suite run
        result = execute_suite_run(request, actor)

        if isinstance(result, dict) and result.get("error"):
            scheduler_logger.error(f"Error executing scheduled suite run: {result}")
        else:
            scheduler_logger.info(f"Successfully queued scheduled suite run for schedule {schedule_id}")

    except Exception as e:
        scheduler_logger.error(f"Error executing scheduled suite run for schedule {schedule_id}: {e}")


def sync_schedules():
    """
    Synchronize schedules from the database to APScheduler.
    This adds new schedules, updates changed ones, and removes deleted ones.
    """
    global scheduler

    scheduler_logger.debug("Syncing schedules from database...")

    try:
        with Session(engine) as db_session:
            # Get all active schedules from database
            db_schedules = db_session.exec(select(SuiteRunSchedule)).all()
            db_schedule_ids = {s.id for s in db_schedules}

            # Get all jobs currently in APScheduler
            current_jobs = {job.id for job in scheduler.get_jobs()}

            # Add or update schedules
            for schedule in db_schedules:
                try:
                    trigger = parse_cron_expression(schedule.schedule, schedule.timezone or "UTC")

                    if schedule.id in current_jobs:
                        # Update existing job
                        scheduler.reschedule_job(schedule.id, trigger=trigger)
                    else:
                        # Add new job
                        scheduler.add_job(
                            execute_scheduled_suite_run,
                            trigger=trigger,
                            id=schedule.id,
                            args=[
                                schedule.id,
                                schedule.suite_id,
                                schedule.environment_id,
                                schedule.concurrency_limit or 10,
                                schedule.created_by,
                            ],
                            replace_existing=True,
                        )
                        scheduler_logger.info(f"Added schedule {schedule.id} to scheduler")

                except Exception as e:
                    scheduler_logger.error(f"Error processing schedule {schedule.id}: {e}")

            # Remove jobs that no longer exist in database
            for job_id in current_jobs:
                if job_id not in db_schedule_ids and job_id != "sync_schedules":
                    scheduler.remove_job(job_id)
                    scheduler_logger.info(f"Removed schedule {job_id} from scheduler")

    except Exception as e:
        scheduler_logger.error(f"Error syncing schedules: {e}")


def signal_handler(signum, frame):
    """Handle shutdown signals gracefully."""
    global running
    scheduler_logger.info("Received shutdown signal, stopping scheduler...")
    running = False


def main():
    """Main entry point for the scheduler service."""
    global scheduler, running

    scheduler_logger.info("Starting APScheduler-based scheduler service...")

    # Set up signal handlers
    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)

    # Initialize scheduler
    scheduler = BackgroundScheduler(
        jobstores={"default": MemoryJobStore()},
        job_defaults={
            "coalesce": True,  # Combine missed runs into one
            "max_instances": 1,  # Only one instance of each job at a time
            "misfire_grace_time": 60 * 5,  # 5 minute grace period for misfires
        },
    )

    # Add the sync job to run every 30 seconds
    scheduler.add_job(sync_schedules, "interval", seconds=30, id="sync_schedules", replace_existing=True)

    # Start the scheduler
    scheduler.start()
    scheduler_logger.info("Scheduler started successfully")

    # Initial sync
    sync_schedules()

    # Keep the main thread alive
    try:
        while running:
            time.sleep(1)
    except (KeyboardInterrupt, SystemExit):
        pass
    finally:
        scheduler_logger.info("Shutting down scheduler...")
        scheduler.shutdown(wait=True)
        scheduler_logger.info("Scheduler stopped")


if __name__ == "__main__":
    main()
