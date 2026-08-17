import asyncio

from fastapi import APIRouter, Depends

from src.core import baselines, test_runs, tests, variants
from src.models.api_schema import (
    ListBaselineReadResponse,
    ListTestRunReadResponse,
    ListVariantReadResponse,
    TestCreateRequest,
    TestNameCreateRequest,
    TestNameReadResponse,
    TestReadResponse,
    TestUpdateRequest,
)
from src.utils import get_actor

router = APIRouter(prefix="/tests")


@router.post("", response_model=TestReadResponse, response_model_exclude_none=True, tags=["Tests"])
async def post_tests(request: TestCreateRequest, actor: dict = Depends(get_actor)):
    return tests.create_test(request, actor)


@router.post("/name", response_model=TestNameReadResponse, response_model_exclude_none=True, tags=["Tests"])
async def post_tests_name(request: TestNameCreateRequest, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during LLM calls (test name generation)
    return await asyncio.to_thread(tests.create_test_name, request, actor)


@router.patch("/{test_id}", response_model=TestReadResponse, response_model_exclude_none=True, tags=["Tests"])
async def patch_tests_id(
    request: TestUpdateRequest,
    test_id: str,
    actor: dict = Depends(get_actor),
):
    return tests.update_test_by_id(request, test_id, actor)


@router.get("/{test_id}", response_model=TestReadResponse, response_model_exclude_none=True, tags=["Tests"])
async def get_tests_id(test_id: str, actor: dict = Depends(get_actor), environment_id: str | None = None):
    return tests.get_test_by_id(test_id, actor, environment_id)


@router.delete("/{test_id}", tags=["Tests"])
async def delete_tests_id(test_id: str, actor: dict = Depends(get_actor)):
    return tests.delete_test_by_id(test_id, actor)


@router.get(
    "/{test_id}/test_runs", response_model=ListTestRunReadResponse, response_model_exclude_none=True, tags=["Tests"]
)
async def get_tests_id_test_runs(
    test_id: str,
    actor: dict = Depends(get_actor),
    environment_id: str | None = None,
    limit: int = 10,
    page: int = 1,
):
    return test_runs.get_test_runs_by_test_id(test_id, actor, environment_id, limit, page)


@router.get(
    "/{test_id}/baselines", response_model=ListBaselineReadResponse, response_model_exclude_none=True, tags=["Tests"]
)
async def get_tests_id_baselines(test_id: str, actor: dict = Depends(get_actor), limit: int = 100, page: int = 1):
    return baselines.get_baselines_by_test_id(test_id, actor, limit, page)


@router.get(
    "/{test_id}/variants", response_model=ListVariantReadResponse, response_model_exclude_none=True, tags=["Tests"]
)
async def get_tests_id_variants(test_id: str, actor: dict = Depends(get_actor), limit: int = 100, page: int = 1):
    return variants.get_variants_by_test_id(test_id, actor, limit, page)
