from fastapi import APIRouter, Depends

from src.core import bots, copy_item, environments, suites
from src.models.api_schema import (
    AllBotTransferReadResponse,
    BotCreateRequest,
    BotReadResponse,
    BotTransferRequest,
    BotUpdateRequest,
    EligibilityReadResponse,
    ListAllSuiteReadResponse,
    ListBotReadResponse,
    ListEnvironmentReadResponse,
    ListSuiteReadResponse,
)
from src.utils import get_actor

router = APIRouter(prefix="/bots")


# Organization bots endpoints (single-tenant mode: returns all bots)
organizations_router = APIRouter(prefix="/organizations")


@organizations_router.get(
    "/{organization_id}/bots",
    response_model=ListBotReadResponse,
    response_model_exclude_none=True,
    tags=["Organizations"],
)
async def get_organization_bots(
    organization_id: str,
    actor: dict = Depends(get_actor),
    limit: int = 100,
    page: int = 1,
):
    """Get all bots for an organization. In single-tenant mode, returns all bots."""
    return bots.get_bots_by_organization_id(organization_id, actor, limit, page)


# User bots endpoints (single-tenant mode: returns all bots)
users_router = APIRouter(prefix="/users")


@users_router.get(
    "/{user_id}/bots",
    response_model=ListBotReadResponse,
    response_model_exclude_none=True,
    tags=["Users"],
)
async def get_user_bots(
    user_id: str,
    actor: dict = Depends(get_actor),
    limit: int = 100,
    page: int = 1,
):
    """Get all bots for a user. In single-tenant mode, returns all bots."""
    return bots.get_bots_by_user_id(user_id, actor, limit, page)


@router.post("", response_model=BotReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def post_bots(request: BotCreateRequest, actor: dict = Depends(get_actor)):
    return bots.create_bot(request, actor)


@router.patch("/{bot_id}", response_model=BotReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def patch_bots_id(request: BotUpdateRequest, bot_id: str, actor: dict = Depends(get_actor)):
    return bots.update_bot_by_id(request, bot_id, actor)


@router.get("/suites", response_model=ListAllSuiteReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def get_all_suites(actor: dict = Depends(get_actor)):
    return suites.get_all_suites(actor)


@router.delete("/{bot_id}", tags=["Bots"])
async def delete_bots_id(bot_id: str, actor: dict = Depends(get_actor)):
    return bots.delete_bot_by_id(bot_id, actor)


@router.get(
    "/{bot_id}/environments",
    response_model=ListEnvironmentReadResponse,
    response_model_exclude_none=True,
    tags=["Bots"],
)
async def get_bots_id_environments(bot_id: str, actor: dict = Depends(get_actor), limit: int = 100, page: int = 1):
    return environments.get_environments_by_bot_id(bot_id, actor, limit, page)


@router.get("/{bot_id}/suites", response_model=ListSuiteReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def get_bots_id_suites(bot_id: str, actor: dict = Depends(get_actor), limit: int = 100, page: int = 1):
    return suites.get_suites_by_bot_id(bot_id, actor, limit, page)


@router.post("/{bot_id}/copy", response_model=BotReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def post_bots_id_copy(bot_id: str, actor: dict = Depends(get_actor)):
    return copy_item.copy_bot_by_id(bot_id, actor)


@router.post("/{bot_id}/suspend", response_model=BotReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def post_bots_id_suspend(bot_id: str, actor: dict = Depends(get_actor)):
    return bots.suspend_bot_by_id(bot_id, actor)


@router.post("/{bot_id}/resume", response_model=BotReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def post_bots_id_resume(bot_id: str, actor: dict = Depends(get_actor)):
    return bots.resume_bot_by_id(bot_id, actor)


@router.get(
    "/{bot_id}/generation/eligible",
    response_model=EligibilityReadResponse,
    response_model_exclude_none=True,
    tags=["Bots"],
)
async def get_bots_generation_eligible(bot_id: str, actor: dict = Depends(get_actor)):
    return bots.is_generation_eligible(bot_id, actor)


@router.post("/transfer", response_model=BotReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def post_bots_transfer(request: BotTransferRequest, actor: dict = Depends(get_actor)):
    return bots.transfer_bot(request, actor)


@router.get("/transfer/all", response_model=AllBotTransferReadResponse, response_model_exclude_none=True, tags=["Bots"])
async def get_bots_transfer(actor: dict = Depends(get_actor)):
    return bots.get_transfer_bots(actor)
