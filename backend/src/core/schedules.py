from datetime import datetime, timezone
from typing import Union

from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.utils import (
    has_viewer_permissions,
    update_db_model_with_request,
)
from src.db import with_db_session
from src.models.api_schema import (
    InvalidPermissionsResponse,
    ListSuiteRunScheduleReadResponse,
    NotFoundResponse,
    PaginationData,
    SuiteRunScheduleCreateRequest,
    SuiteRunScheduleReadResponse,
    SuiteRunScheduleUpdateRequest,
)
from src.models.db_schema import Environment, Suite, SuiteRunSchedule
from src.settings import logger


def create_local_schedule(
    schedule_id: str,
    cron_schedule: str,
    timezone: str,
    suite_id: str,
    environment_id: str,
    concurrency_limit: int,
    actor: dict,
):
    """
    Log schedule creation. The scheduler service will pick up this schedule
    on its next sync cycle (runs every 30 seconds).
    """
    logger.info(
        f"Schedule created: {schedule_id} - {cron_schedule} ({timezone}) "
        f"for suite {suite_id}, environment {environment_id}"
    )


def modify_local_schedule(
    schedule_id: str,
    cron_schedule: str,
    timezone: str,
    suite_id: str,
    environment_id: str,
    concurrency_limit: int,
    actor: dict,
):
    """
    Log schedule modification. The scheduler service will pick up this change
    on its next sync cycle (runs every 30 seconds).
    """
    logger.info(
        f"Schedule modified: {schedule_id} - {cron_schedule} ({timezone}) "
        f"for suite {suite_id}, environment {environment_id}"
    )


def delete_local_schedule(schedule_id: str) -> None:
    """
    Log schedule deletion. The scheduler service will remove this schedule
    on its next sync cycle (runs every 30 seconds).
    """
    logger.info(f"Schedule deleted: {schedule_id}")


@with_db_session
def get_suite_run_schedules(
    actor: dict, suite_id: str, environment_id: str, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteRunScheduleReadResponse]:
    if not suite_id or not environment_id:
        return NotFoundResponse(SuiteRunSchedule)

    # get suite
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get schedule
    get_schedule = db_session.exec(
        select(SuiteRunSchedule).where(
            SuiteRunSchedule.suite_id == suite_id,
            SuiteRunSchedule.environment_id == environment_id,
        )
    ).one_or_none()

    if not get_schedule:
        return NotFoundResponse(SuiteRunSchedule)

    return SuiteRunScheduleReadResponse.model_validate(get_schedule)


@with_db_session
def create_suite_run_schedule(
    request: SuiteRunScheduleCreateRequest, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteRunScheduleReadResponse]:
    get_suite = db_session.get(Suite, request.suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # Check that actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # Only allow 1 schedule per suite + environment
    get_existing_schedule: SuiteRunSchedule | None = db_session.exec(
        select(SuiteRunSchedule).where(
            SuiteRunSchedule.suite_id == request.suite_id,
            SuiteRunSchedule.environment_id == request.environment_id,
        )
    ).one_or_none()

    # If it exists, modify existing
    if get_existing_schedule:
        get_existing_schedule = update_db_model_with_request(get_existing_schedule, request, db_session, actor)

        # Log schedule modification (scheduler service will pick it up)
        modify_local_schedule(
            schedule_id=get_existing_schedule.id,
            cron_schedule=get_existing_schedule.schedule,
            timezone=get_existing_schedule.timezone or "UTC",
            suite_id=get_existing_schedule.suite_id,
            environment_id=get_existing_schedule.environment_id,
            concurrency_limit=get_existing_schedule.concurrency_limit,
            actor=actor,
        )

        return SuiteRunScheduleReadResponse.model_validate(get_existing_schedule)

    # Otherwise, create new one
    new_schedule = SuiteRunSchedule.model_validate(
        request.model_dump()
        | {
            "created_by": actor.get("id", "unknown"),
            "last_updated_by": actor.get("id", "unknown"),
            "count_past_runs": 0,
        }
    )
    db_session.add(new_schedule)
    db_session.commit()
    db_session.refresh(new_schedule)

    # Log schedule creation (scheduler service will pick it up)
    create_local_schedule(
        schedule_id=new_schedule.id,
        cron_schedule=new_schedule.schedule,
        timezone=new_schedule.timezone or "UTC",
        suite_id=new_schedule.suite_id,
        environment_id=new_schedule.environment_id,
        concurrency_limit=new_schedule.concurrency_limit,
        actor=actor,
    )

    return SuiteRunScheduleReadResponse.model_validate(new_schedule)


@with_db_session
def update_suite_run_schedule_by_id(
    schedule_id: str,
    request: SuiteRunScheduleUpdateRequest,
    actor: dict,
    db_session: Session,
):
    # Find schedule
    get_schedule = db_session.get(SuiteRunSchedule, schedule_id)

    # Check that actor has viewer permissions
    if not has_viewer_permissions(actor, get_schedule.suite.bot):
        return InvalidPermissionsResponse()

    # Update schedule
    get_schedule: SuiteRunSchedule = update_db_model_with_request(get_schedule, request, db_session, actor)

    # Commit changes
    db_session.commit()

    # Log schedule modification (scheduler service will pick it up)
    modify_local_schedule(
        schedule_id=get_schedule.id,
        cron_schedule=get_schedule.schedule,
        timezone=get_schedule.timezone or "UTC",
        suite_id=get_schedule.suite_id,
        environment_id=get_schedule.environment_id,
        concurrency_limit=get_schedule.concurrency_limit,
        actor=actor,
    )

    return SuiteRunScheduleReadResponse.model_validate(get_schedule)


@with_db_session
def delete_suite_run_schedule_by_id(
    schedule_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteRunScheduleReadResponse]:
    get_schedule = db_session.get(SuiteRunSchedule, schedule_id)

    if not get_schedule:
        return NotFoundResponse(SuiteRunSchedule)

    if not has_viewer_permissions(actor, get_schedule.suite.bot):
        return InvalidPermissionsResponse()

    db_session.delete(get_schedule)
    db_session.commit()

    # Log schedule deletion (scheduler service will remove it)
    delete_local_schedule(schedule_id)

    return SuiteRunScheduleReadResponse.model_validate(get_schedule)


@with_db_session
def get_suite_run_schedules_by_suite_id(
    suite_id: str, actor: dict, limit: int, page: int, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListSuiteRunScheduleReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # update schedule's count_past_runs if its set to None
    for schedule in get_suite.suite_run_schedules:
        if schedule.count_past_runs is None:
            schedule.count_past_runs = 0

    db_session.commit()

    offset = (page - 1) * limit
    get_schedules = db_session.exec(
        select(SuiteRunSchedule)
        .where(SuiteRunSchedule.suite_id == suite_id)
        .order_by(SuiteRunSchedule.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    return ListSuiteRunScheduleReadResponse(
        data=[SuiteRunScheduleReadResponse.model_validate(schedule) for schedule in get_schedules],
        pagination=PaginationData(items_len=len(get_suite.suite_run_schedules), limit=limit, page=page),
    )


@with_db_session
def get_suite_run_schedules_by_environment_id(
    environment_id: str, actor: dict, limit: int, page: int, db_session: Session
):
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_viewer_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    # update schedule's count_past_runs if its set to None
    for schedule in get_environment.suite_run_schedules:
        if schedule.count_past_runs is None:
            schedule.count_past_runs = 0

    db_session.commit()

    offset = (page - 1) * limit
    get_schedules = db_session.exec(
        select(SuiteRunSchedule)
        .where(SuiteRunSchedule.environment_id == environment_id)
        .order_by(SuiteRunSchedule.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    return ListSuiteRunScheduleReadResponse(
        data=[SuiteRunScheduleReadResponse.model_validate(schedule) for schedule in get_schedules],
        pagination=PaginationData(items_len=len(get_environment.suite_run_schedules), limit=limit, page=page),
    )
