import asyncio

from fastapi import APIRouter, Depends

from src.core import variant_runs, variants
from src.models.api_schema import (
    VariantCreateRequest,
    VariantReadResponse,
    VariantRunReadResponse,
    VariantUpdateRequest,
)
from src.utils import get_actor

router = APIRouter(prefix="/variants")


@router.post("", response_model=VariantReadResponse, response_model_exclude_none=True, tags=["Variants"])
async def post_variants(request: VariantCreateRequest, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking during LLM calls (detect_language)
    return await asyncio.to_thread(variants.create_variant, request, actor)


@router.post(
    "/{variant_id}/stop",
    response_model=VariantRunReadResponse,
    response_model_exclude_none=True,
    tags=["Variants"],
)
async def post_variant_runs_id_stop(variant_id: str, actor: dict = Depends(get_actor)):
    return variant_runs.variant_run_stop_by_variant_id(variant_id, actor)


@router.post("/{variant_id}/delete_runs", tags=["Variants"])
async def post_variant_runs_id_delete_runs(variant_id: str, actor: dict = Depends(get_actor)):
    return variant_runs.variant_run_delete_by_variant_id(variant_id, actor)


@router.get("/{variant_id}", response_model=VariantReadResponse, response_model_exclude_none=True, tags=["Variants"])
async def get_variants_id(variant_id: str, actor: dict = Depends(get_actor)):
    return variants.get_variant_by_id(variant_id, actor)


@router.patch("/{variant_id}", response_model=VariantReadResponse, response_model_exclude_none=True, tags=["Variants"])
async def patch_variants_id(request: VariantUpdateRequest, variant_id: str, actor: dict = Depends(get_actor)):
    return variants.update_variant_by_id(request, variant_id, actor)


@router.delete("/{variant_id}", tags=["Variants"])
async def delete_variant_id(variant_id: str, actor: dict = Depends(get_actor)):
    return variants.delete_variant_by_id(variant_id, actor)
