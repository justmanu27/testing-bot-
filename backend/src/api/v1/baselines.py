import asyncio

from fastapi import APIRouter, Depends

from src.core import baselines
from src.models.api_schema import (
    BaselineCreateRequest,
    BaselineReadResponse,
    BaselineUpdateRequest,
)
from src.utils import get_actor

router = APIRouter(prefix="/baselines")


@router.post("", response_model=BaselineReadResponse, response_model_exclude_none=True, tags=["Baselines"])
async def post_baselines(
    request: BaselineCreateRequest,
    actor: dict = Depends(get_actor),
):
    # Run in thread pool to avoid blocking the event loop during LLM API calls
    return await asyncio.to_thread(baselines.create_baseline, request, actor)


@router.get("/{baseline_id}", response_model=BaselineReadResponse, response_model_exclude_none=True, tags=["Baselines"])
async def get_baselines_id(baseline_id: str, actor: dict = Depends(get_actor)):
    return baselines.get_baseline_by_id(baseline_id, actor)


@router.patch(
    "/{baseline_id}", response_model=BaselineReadResponse, response_model_exclude_none=True, tags=["Baselines"]
)
async def patch_baselines_id(baseline_id: str, request: BaselineUpdateRequest, actor: dict = Depends(get_actor)):
    return baselines.update_baseline_by_id(baseline_id, request, actor)


@router.delete("/{baseline_id}", tags=["Baselines"])
async def delete_baselines_id(baseline_id: str, actor: dict = Depends(get_actor)):
    return baselines.delete_baseline_by_id(baseline_id, actor)
