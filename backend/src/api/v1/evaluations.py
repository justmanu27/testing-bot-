import asyncio

from fastapi import APIRouter, Depends

from src.core import evaluations
from src.models.api_schema import (
    EvaluationCloudErrorRequest,
    EvaluationCreateRequest,
    EvaluationReadResponse,
    EvaluationRebaselineRequest,
)
from src.utils import get_actor

router = APIRouter(prefix="/evaluations")


@router.post("", response_model=EvaluationReadResponse, response_model_exclude_none=True, tags=["Evaluations"])
async def post_evaluations(
    request: EvaluationCreateRequest,
    actor: dict = Depends(get_actor),
):
    # Run in thread pool to avoid blocking the event loop during LLM API calls
    response = await asyncio.to_thread(evaluations.create_evaluation, request, actor)

    if not isinstance(response, EvaluationReadResponse):
        return response

    # Run evaluation in thread pool (contains LLM calls)
    await asyncio.to_thread(evaluations.with_db_session_evaluate_conversation, response.id, actor)

    return response


@router.post(
    "/cloud_error", response_model=EvaluationReadResponse, response_model_exclude_none=True, tags=["Evaluations"]
)
async def post_evaluations_cloud_error(request: EvaluationCloudErrorRequest, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking the event loop during LLM API calls
    return await asyncio.to_thread(evaluations.evaluation_cloud_error, request, actor)


@router.post(
    "/rebaseline",
    response_model=EvaluationReadResponse,
    response_model_exclude_none=True,
    tags=["Evaluations"],
)
async def post_evaluations_rebaseline(request: EvaluationRebaselineRequest, actor: dict = Depends(get_actor)):
    # Run in thread pool to avoid blocking the event loop during LLM API calls
    return await asyncio.to_thread(evaluations.rebaseline_evaluation, request, actor)
