from datetime import datetime, timezone
from typing import Dict, Union

from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.utils import get_all_screenshot_urls, has_viewer_permissions
from src.db import with_db_session
from src.models.api_schema import (
    InvalidPermissionsResponse,
    ListTestRunReadResponse,
    NotFoundResponse,
    PaginationData,
    SuccessResponse,
    TestRunCreateRequest,
    TestRunReadResponse,
)
from src.models.db_schema import Environment, SuiteRun, Test, TestRun
from src.models.enums import RunStatusEnum


@with_db_session
def create_test_run(request: TestRunCreateRequest, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TestRunReadResponse]:
    get_environment = db_session.get(Environment, request.environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_viewer_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    new_test_run = TestRun.model_validate(
        request.model_dump()
        | {
            "status": RunStatusEnum.RUNNING,
            "status_info": "0",
            "created_by": actor.get("id", "unknown"),
            "last_updated_by": actor.get("id", "unknown"),
        }
    )
    db_session.add(new_test_run)
    db_session.commit()
    db_session.refresh(new_test_run)

    return TestRunReadResponse.model_validate(new_test_run)


@with_db_session
def get_test_run_by_id(test_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TestRunReadResponse]:
    get_test_run = db_session.get(TestRun, test_run_id)

    if not get_test_run:
        return NotFoundResponse(TestRun)

    if not has_viewer_permissions(actor, get_test_run.environment.bot):
        return InvalidPermissionsResponse()

    response = TestRunReadResponse.model_validate(get_test_run)

    # go through all evaluations and check if any have screenshots (if so set to True)
    for variant_run in response.variant_runs:
        for evaluation in variant_run.evaluations:
            screenshots = get_all_screenshot_urls(evaluation.id)
            if screenshots:
                evaluation.screenshots = screenshots

    return response


@with_db_session
def get_test_runs_by_test_id(
    test_id: str, actor: dict, environment_id: str | None, limit: int, page: int, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListTestRunReadResponse]:
    get_test = db_session.get(Test, test_id)

    if not get_test:
        return NotFoundResponse(Test)

    if not has_viewer_permissions(actor, get_test.suite.bot):
        return InvalidPermissionsResponse()

    db_query = select(TestRun).where(TestRun.test_id == test_id)

    num_all_test_runs = len(get_test.test_runs)

    if environment_id:
        db_query = db_query.where(TestRun.environment_id == environment_id)
        num_all_test_runs = len(db_session.exec(db_query).all())
    offset = (page - 1) * limit
    get_test_runs = db_session.exec(db_query.order_by(TestRun.created_at.desc()).limit(limit).offset(offset)).all()
    return ListTestRunReadResponse(
        data=[TestRunReadResponse.model_validate(test_run) for test_run in get_test_runs],
        pagination=PaginationData(items_len=num_all_test_runs, limit=limit, page=page),
    )


@with_db_session
def get_test_runs_by_suite_run_id(suite_run_id: str, actor: dict, limit: int, page: int, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListTestRunReadResponse]:
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    if not has_viewer_permissions(actor, get_suite_run.environment.bot):
        return InvalidPermissionsResponse()

    offset = (page - 1) * limit
    get_test_runs = db_session.exec(
        select(TestRun)
        .where(TestRun.suite_run_id == suite_run_id)
        .order_by(TestRun.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return ListTestRunReadResponse(
        data=[TestRunReadResponse.model_validate(test_run) for test_run in get_test_runs],
        pagination=PaginationData(items_len=len(get_suite_run.test_runs), limit=limit, page=page),
    )


@with_db_session
def get_test_runs_by_environment_id(environment_id: str, actor: dict, limit: int, page: int, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListTestRunReadResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_viewer_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    offset = (page - 1) * limit
    get_test_runs = db_session.exec(
        select(TestRun)
        .where(TestRun.environment_id == environment_id)
        .order_by(TestRun.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return ListTestRunReadResponse(
        data=[TestRunReadResponse.model_validate(test_run) for test_run in get_test_runs],
        pagination=PaginationData(items_len=len(get_environment.test_runs), limit=limit, page=page),
    )


@with_db_session
def test_run_stop_by_id(test_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TestRunReadResponse]:
    get_test_run = db_session.get(TestRun, test_run_id)

    if not get_test_run:
        return NotFoundResponse(TestRun)

    if not has_viewer_permissions(actor, get_test_run.environment.bot):
        return InvalidPermissionsResponse()

    # If the test isn't running, return
    if get_test_run.status not in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
        return TestRunReadResponse.model_validate(get_test_run)

    # Check if is a part of suite_run, and no other test_runs are running
    get_suite_run: SuiteRun = get_test_run.suite_run
    if get_suite_run:
        other_test_runs = [test_run for test_run in get_suite_run.test_runs if test_run.id != get_test_run.id]

        if not any(
            test_run.status in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING] for test_run in other_test_runs
        ):
            # If its the only test run, set suite run to stopped
            if len(get_suite_run.test_runs) == 1:
                get_suite_run.status = RunStatusEnum.STOPPED
                get_suite_run.status_info = "Stopped by user."
                get_suite_run.completed_at = datetime.now(timezone.utc)
                get_suite_run.last_updated_at = datetime.now(timezone.utc)
                get_suite_run.last_updated_by = actor.get("id", "unknown")

            # If all test_runs were stopped, set status to stopped
            elif all(test_run.status == RunStatusEnum.STOPPED for test_run in other_test_runs):
                get_suite_run.status = RunStatusEnum.STOPPED
                get_suite_run.status_info = "Stopped by user."
                get_suite_run.completed_at = datetime.now(timezone.utc)
                get_suite_run.last_updated_at = datetime.now(timezone.utc)
                get_suite_run.last_updated_by = actor.get("id", "unknown")

            # Otherwise, set status to mixed
            else:
                get_suite_run.status = RunStatusEnum.MIXED
                get_suite_run.status_info = "1 or more Test Runs were stopped by a user."
                get_suite_run.last_updated_at = datetime.now(timezone.utc)
                get_suite_run.last_updated_by = actor.get("id", "unknown")
                # Update suite run status info
                total_pass_rate = 0
                pass_rate_count = 0
                for test_run in other_test_runs:
                    if test_run.status in (RunStatusEnum.PASS, RunStatusEnum.FAIL, RunStatusEnum.MIXED):
                        total_pass_rate += test_run.pass_rate
                        pass_rate_count += 1
                get_suite_run.pass_rate = total_pass_rate / (pass_rate_count if pass_rate_count > 0 else 1)

    get_test_run.status = RunStatusEnum.STOPPED
    get_test_run.status_info = "Stopped by user."
    get_test_run.completed_at = datetime.now(timezone.utc)
    get_test_run.last_updated_at = datetime.now(timezone.utc)
    get_test_run.last_updated_by = actor.get("id", "unknown")
    db_session.commit()

    return TestRunReadResponse.model_validate(get_test_run)


@with_db_session
def delete_test_run_by_id(test_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    get_test_run = db_session.get(TestRun, test_run_id)

    if not get_test_run:
        return NotFoundResponse(TestRun)

    if not has_viewer_permissions(actor, get_test_run.environment.bot):
        return InvalidPermissionsResponse()

    # Check if test run is only test_run in suite_run, if so delete suite_run
    get_suite_run: SuiteRun = get_test_run.suite_run
    if get_suite_run and len(get_suite_run.test_runs) == 1:
        db_session.delete(get_suite_run)
    else:
        db_session.delete(get_test_run)

    db_session.commit()

    return SuccessResponse(message="Test run deleted successfully")
