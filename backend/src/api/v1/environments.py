from fastapi import APIRouter, Depends

from src.core import environments
from src.models.api_schema import (
    AuthReplayRequest,
    AuthReplayResponse,
    EnvironmentCreateRequest,
    EnvironmentReadResponse,
    EnvironmentUpdateRequest,
)
from src.utils import get_actor

router = APIRouter(prefix="/environments")


@router.post("", response_model=EnvironmentReadResponse, response_model_exclude_none=True, tags=["Environments"])
async def post_environments(request: EnvironmentCreateRequest, actor: dict = Depends(get_actor)):
    return environments.create_environment(request, actor)


@router.post(
    "/{environment_id}/suspend",
    response_model=EnvironmentReadResponse,
    response_model_exclude_none=True,
    tags=["Environments"],
)
async def post_environments_id_suspend(environment_id: str, actor: dict = Depends(get_actor)):
    return environments.suspend_environment_by_id(environment_id, actor)


@router.post(
    "/{environment_id}/resume",
    response_model=EnvironmentReadResponse,
    response_model_exclude_none=True,
    tags=["Environments"],
)
async def post_environments_id_resume(environment_id: str, actor: dict = Depends(get_actor)):
    return environments.resume_environment_by_id(environment_id, actor)


@router.patch(
    "/{environment_id}",
    response_model=EnvironmentReadResponse,
    response_model_exclude_none=True,
    tags=["Environments"],
)
async def patch_environments_id(
    request: EnvironmentUpdateRequest, environment_id: str, actor: dict = Depends(get_actor)
):
    return environments.update_environment_by_id(request, environment_id, actor)


@router.get(
    "/{environment_id}",
    response_model=EnvironmentReadResponse,
    response_model_exclude_none=True,
    tags=["Environments"],
)
async def get_environments_id(environment_id: str, actor: dict = Depends(get_actor)):
    return environments.get_environment_by_id(environment_id, actor)


@router.delete("/{environment_id}", tags=["Environments"])
async def delete_environments_id(environment_id: str, actor: dict = Depends(get_actor)):
    return environments.delete_environment_by_id(environment_id, actor)


@router.post(
    "/{environment_id}/auth_replay",
    tags=["Environments"],
)
async def post_environments_id_auth_replay(
    request: AuthReplayRequest, environment_id: str, actor: dict = Depends(get_actor)
):
    return environments.create_auth_replay(request, environment_id, actor)


@router.get(
    "/{environment_id}/auth_replay",
    response_model=AuthReplayResponse,
    response_model_exclude_none=True,
    tags=["Environments"],
)
async def get_environments_id_auth_replay(environment_id: str, actor: dict = Depends(get_actor)):
    return environments.get_auth_replay(environment_id, actor)
