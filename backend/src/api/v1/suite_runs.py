import asyncio

from fastapi import APIRouter, Depends

from src.core import schedules, suite_runs
from src.models.api_schema import (
    SuiteRunCreateRequest,
    SuiteRunExecuteRequest,
    SuiteRunReadResponse,
    SuiteRunRebaselineRequest,
    SuiteRunScheduleCreateRequest,
    SuiteRunScheduleReadResponse,
    SuiteRunScheduleUpdateRequest,
    SuiteRunUpdateRequest,
)
from src.utils import get_actor

router = APIRouter(prefix="/suite_runs")


@router.get(
    "/schedules",
    response_model=SuiteRunScheduleReadResponse,
    response_model_exclude_none=True,
    tags=["Suite Runs"],
)
async def get_suite_run_schedules(actor: dict = Depends(get_actor), suite_id: str = None, environment_id: str = None):
    return schedules.get_suite_run_schedules(actor, suite_id, environment_id)


@router.post(
    "/schedules",
    response_model=SuiteRunScheduleReadResponse,
    response_model_exclude_none=True,
    tags=["Suite Runs"],
)
async def post_suite_runs_schedules(request: SuiteRunScheduleCreateRequest, actor: dict = Depends(get_actor)):
    return schedules.create_suite_run_schedule(request, actor)


@router.patch(
    "/schedules/{schedule_id}",
    response_model=SuiteRunScheduleReadResponse,
    response_model_exclude_none=True,
    tags=["Suite Runs"],
)
async def patch_suite_runs_schedules_id(
    schedule_id: str, request: SuiteRunScheduleUpdateRequest, actor: dict = Depends(get_actor)
):
    return schedules.update_suite_run_schedule_by_id(schedule_id, request, actor)


@router.patch(
    "/{suite_run_id}",
    response_model=SuiteRunReadResponse,
    response_model_exclude_none=True,
    tags=["Suite Runs"],
)
async def patch_suite_runs_id(suite_run_id: str, request: SuiteRunUpdateRequest, actor: dict = Depends(get_actor)):
    return suite_runs.update_suite_run_by_id(suite_run_id, request, actor)


@router.delete(
    "/schedules/{schedule_id}",
    tags=["Suite Runs"],
)
async def delete_suite_runs_schedules_id(schedule_id: str, actor: dict = Depends(get_actor)):
    return schedules.delete_suite_run_schedule_by_id(schedule_id, actor)


@router.post("", response_model=SuiteRunReadResponse, response_model_exclude_none=True, tags=["Suite Runs"])
async def post_suite_runs(request: SuiteRunCreateRequest, actor: dict = Depends(get_actor)):
    return suite_runs.create_suite_run(request, actor)


@router.post("/execute", response_model_exclude_none=True, tags=["Suite Runs"])
async def post_suite_run_execute(request: SuiteRunExecuteRequest, actor: dict = Depends(get_actor)):
    return suite_runs.execute_suite_run(request, actor)


@router.post("/stop_all", response_model_exclude_none=True, tags=["Suite Runs"])
async def post_suite_run_stop_all(actor: dict = Depends(get_actor)):
    return suite_runs.stop_all_suite_runs(actor)


@router.post(
    "/{suite_run_id}/stop",
    response_model=SuiteRunReadResponse,
    response_model_exclude_none=True,
    tags=["Suite Runs"],
)
async def post_suite_runs_id_stop(suite_run_id: str, actor: dict = Depends(get_actor)):
    return suite_runs.suite_run_stop_by_id(suite_run_id, actor)


@router.post(
    "/{suite_run_id}/rebaseline",
    response_model=SuiteRunReadResponse,
    response_model_exclude_none=True,
    tags=["Suite Runs"],
)
async def post_suite_runs_id_rebaseline(
    suite_run_id: str, request: SuiteRunRebaselineRequest, actor: dict = Depends(get_actor)
):
    return suite_runs.rebaseline_suite_run_by_id(suite_run_id, request, actor)


@router.get(
    "/{suite_run_id}",
    response_model=SuiteRunReadResponse,
    response_model_exclude_none=True,
    tags=["Suite Runs"],
)
async def get_suite_runs_id(suite_run_id: str, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during potential LLM calls (failure categorization)
    return await asyncio.to_thread(suite_runs.get_suite_run_by_id, suite_run_id, actor)


@router.delete(
    "/{suite_run_id}",
    tags=["Suite Runs"],
)
async def delete_suite_runs_id(suite_run_id: str, actor: dict = Depends(get_actor)):
    return suite_runs.delete_suite_run_by_id(suite_run_id, actor)
