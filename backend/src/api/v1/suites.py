import asyncio

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response

from src.core import copy_item, framework, schedules, suite_runs, suites, tests
from src.models.api_schema import (
    EvaluationFrameworkReadResponse,
    FrameworkFeedbackCreateRequest,
    FrameworkFeedbackReadResponse,
    FrameworkFeedbackUpdateRequest,
    ListFrameworkFeedbackReadResponse,
    ListSuiteAllBaselinesReadResponse,
    ListSuiteRunReadResponse,
    ListSuiteRunScheduleReadResponse,
    ListTestReadResponse,
    SuiteCreatePresetRequest,
    SuiteCreateRequest,
    SuiteCsvGenerateRequest,
    SuiteImportRequest,
    SuiteReadResponse,
    SuiteUpdateRequest,
)
from src.utils import get_actor

router = APIRouter(prefix="/suites")


@router.post("", response_model=SuiteReadResponse, response_model_exclude_none=True, tags=["Suites"])
async def post_suites(request: SuiteCreateRequest, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during LLM calls (generate_default_success_criteria)
    return await asyncio.to_thread(suites.create_suite, request, actor)


@router.post("/preset", response_model=SuiteReadResponse, response_model_exclude_none=True, tags=["Suites"])
async def post_suites_preset(request: SuiteCreatePresetRequest, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during LLM calls (generate_tests_from_preset)
    return await asyncio.to_thread(suites.create_suite_preset, request, actor)


@router.post("/csv_generate", response_model=SuiteReadResponse, response_model_exclude_none=True, tags=["Suites"])
async def post_suites_csv_generate(
    file: UploadFile = File(...),
    bot_id: str = Form(...),
    suite_id: str | None = Form(None),
    name: str | None = Form(None),
    actor: dict = Depends(get_actor),
):
    request = SuiteCsvGenerateRequest(
        file=file,
        bot_id=bot_id,
        suite_id=suite_id,
        name=name,
    )
    # Run in thread pool to avoid blocking during LLM calls (detect_language)
    return await asyncio.to_thread(suites.create_suite_csv_generate, request, actor)


@router.patch("/{suite_id}", response_model=SuiteReadResponse, response_model_exclude_none=True, tags=["Suites"])
async def patch_suites_id(request: SuiteUpdateRequest, suite_id: str, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during LLM calls (generate_default_success_criteria)
    return await asyncio.to_thread(suites.update_suite_by_id, request, suite_id, actor)


@router.get("/{suite_id}", response_model=SuiteReadResponse, response_model_exclude_none=True, tags=["Suites"])
async def get_suites_id(suite_id: str, actor: dict = Depends(get_actor)):
    return suites.get_suite_by_id(suite_id, actor)


@router.delete("/{suite_id}", tags=["Suites"])
async def delete_suites_id(suite_id: str, actor: dict = Depends(get_actor)):
    return suites.delete_suite_by_id(suite_id, actor)


@router.get(
    "/{suite_id}/suite_runs",
    response_model=ListSuiteRunReadResponse,
    response_model_exclude_none=True,
    tags=["Suites"],
)
async def get_suites_id_suite_runs(
    suite_id: str, actor: dict = Depends(get_actor), environment_id: str | None = None, limit: int = 10, page: int = 1
):
    return suite_runs.get_suite_runs_by_suite_id(suite_id, actor, environment_id, limit, page)


@router.get("/{suite_id}/tests", response_model=ListTestReadResponse, response_model_exclude_none=True, tags=["Suites"])
async def get_suites_id_tests(
    suite_id: str,
    actor: dict = Depends(get_actor),
    environment_id: str | None = None,
    limit: int = 500,
    page: int = 1,
):
    return tests.get_tests_by_suite_id(suite_id, actor, environment_id, limit, page)


@router.get("/{suite_id}/variant_csv", response_class=Response, tags=["Suites"])
async def get_suites_id_variant_csv(suite_id: str, actor: dict = Depends(get_actor)):
    return suites.get_variant_csv(suite_id, actor)


@router.get(
    "/{suite_id}/all_baselines",
    response_model=ListSuiteAllBaselinesReadResponse,
    response_model_exclude_none=True,
    tags=["Suites"],
)
async def get_suites_id_all_baselines(suite_id: str, actor: dict = Depends(get_actor)):
    return suites.get_all_baselines(suite_id, actor)


@router.post("/{suite_id}/copy", response_model=SuiteReadResponse, response_model_exclude_none=True, tags=["Suites"])
async def post_suites_id_copy(request: SuiteUpdateRequest, suite_id: str, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during potential LLM calls
    copy_response = await asyncio.to_thread(copy_item.copy_suite_by_id, suite_id, actor)

    # then update suite with override information
    if isinstance(copy_response, SuiteReadResponse):
        return await asyncio.to_thread(suites.update_suite_by_id, request, copy_response.id, actor)

    return copy_response


@router.post("/import", response_model=SuiteReadResponse, response_model_exclude_none=True, tags=["Suites"])
async def post_suites_id_import(request: SuiteImportRequest, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during potential LLM calls
    return await asyncio.to_thread(suites.import_suite_by_id, request, actor)


@router.get(
    "/{suite_id}/schedules",
    response_model=ListSuiteRunScheduleReadResponse,
    response_model_exclude_none=True,
    tags=["Suites"],
)
async def get_suites_id_schedules(suite_id: str, actor: dict = Depends(get_actor), limit: int = 100, page: int = 1):
    return schedules.get_suite_run_schedules_by_suite_id(suite_id, actor, limit, page)


@router.get(
    "/{suite_id}/feedback",
    response_model=ListFrameworkFeedbackReadResponse,
    response_model_exclude_none=True,
    tags=["Suites"],
)
async def get_suites_id_framework_feedback(suite_id: str, actor: dict = Depends(get_actor)):
    return framework.get_framework_feedback_by_suite_id(suite_id, actor)


@router.post(
    "/{suite_id}/feedback",
    response_model=FrameworkFeedbackReadResponse,
    response_model_exclude_none=True,
    tags=["Suites"],
)
async def post_suites_id_feedback(
    request: FrameworkFeedbackCreateRequest, suite_id: str, actor: dict = Depends(get_actor)
):
    # Run in thread pool to avoid blocking during LLM calls (framework snippet generation)
    return await asyncio.to_thread(framework.create_framework_feedback, request, suite_id, actor)


@router.delete(
    "/{suite_id}/feedback/{feedback_id}",
    tags=["Suites"],
)
async def delete_suites_id_feedback(suite_id: str, feedback_id: str, actor: dict = Depends(get_actor)):
    return framework.delete_framework_feedback(suite_id, feedback_id, actor)


@router.patch(
    "/{suite_id}/feedback/{feedback_id}",
    response_model=FrameworkFeedbackReadResponse,
    response_model_exclude_none=True,
    tags=["Suites"],
)
async def patch_suites_id_feedback(
    request: FrameworkFeedbackUpdateRequest, suite_id: str, feedback_id: str, actor: dict = Depends(get_actor)
):
    # Run in thread pool to avoid blocking during potential LLM calls
    return await asyncio.to_thread(framework.update_framework_feedback, request, suite_id, feedback_id, actor)


@router.post(
    "/{suite_id}/framework/regenerate",
    response_model=EvaluationFrameworkReadResponse,
    response_model_exclude_none=True,
    tags=["Suites"],
)
async def post_suites_id_framework_regenerate(suite_id: str, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during LLM calls (generate_evaluation_framework)
    return await asyncio.to_thread(framework.regenerate_evaluation_framework, suite_id, actor)


@router.get(
    "/{suite_id}/framework",
    response_model=EvaluationFrameworkReadResponse,
    response_model_exclude_none=True,
    tags=["Suites"],
)
async def get_suites_id_framework(suite_id: str, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during potential LLM calls (get_evaluation_framework)
    return await asyncio.to_thread(framework.get_evaluation_framework_by_suite_id, suite_id, actor)
