"""
Bot management - simplified for single-tenant self-hosted deployment.
"""
from datetime import datetime, timezone
from typing import Dict, Union

from sqlmodel import func, select
from sqlmodel.orm.session import Session

from src.core.utils import (
    DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT,
    DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS,
    get_ideal_variant,
    has_admin_permissions,
    has_viewer_permissions,
    update_db_model_with_request,
)
from src.db import with_db_session
from src.models.api_schema import (
    BotCreateRequest,
    BotReadResponse,
    BotUpdateRequest,
    EligibilityReadResponse,
    InvalidPermissionsResponse,
    ListBotReadResponse,
    NotFoundResponse,
    PaginationData,
    SuccessResponse,
)
from src.models.db_schema import Bot, Environment, EnvironmentStatusEnum, Suite
from src.models.enums import InteractionTypeEnum
from src.settings import logger
from src.utils import get_default_success_criteria


@with_db_session
def resume_bot_by_id(bot_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, BotReadResponse]:
    """Resumes all environments for this Bot."""
    get_bot = db_session.get(Bot, bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    for environment in get_bot.environments:
        environment.status = EnvironmentStatusEnum.ACTIVE
        environment.status_last_changed_at = datetime.now(timezone.utc)
        environment.status_last_changed_by = actor.get("id", "system")

    db_session.commit()
    return BotReadResponse.model_validate(get_bot)


@with_db_session
def suspend_bot_by_id(bot_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, BotReadResponse]:
    """Suspends all environments for this Bot."""
    get_bot = db_session.get(Bot, bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    for environment in get_bot.environments:
        environment.status = EnvironmentStatusEnum.SUSPENDED
        environment.status_last_changed_at = datetime.now(timezone.utc)
        environment.status_last_changed_by = actor.get("id", "system")

    db_session.commit()
    return BotReadResponse.model_validate(get_bot)


@with_db_session
def is_generation_eligible(bot_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, EligibilityReadResponse]:
    get_bot = db_session.get(Bot, bot_id)
    if not get_bot:
        return NotFoundResponse(Bot)

    # Check if the bot has an ideal variant
    if get_ideal_variant(get_bot):
        return EligibilityReadResponse(eligible=True)

    return EligibilityReadResponse(eligible=False)


@with_db_session
def create_bot(request: BotCreateRequest, actor: dict, db_session: Session) -> BotReadResponse:
    """Create a new bot. Single-tenant mode: no user/org required."""
    
    # if the interaction type was not specified, default to chat
    if not request.interaction_type:
        request.interaction_type = InteractionTypeEnum.CHAT

    new_bot = Bot.model_validate(
        request.model_dump(exclude={"organization_id", "user_id", "generate_placeholder_children", "designation"})
        | {"created_by": actor.get("id", "system"), "last_updated_by": actor.get("id", "system")}
    )
    db_session.add(new_bot)
    db_session.commit()
    db_session.refresh(new_bot)

    # if generate_placeholder_children is passed, we should create a default suite and environment
    if request.generate_placeholder_children:
        new_suite = Suite(
            name="Suite 1",
            bot_id=new_bot.id,
            created_by=actor.get("id", "system"),
            last_updated_by=actor.get("id", "system"),
            reporting_performance_threshold_percent=DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT,
            reporting_performance_threshold_seconds=DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS,
        )

        # Generate default success criteria
        new_suite.default_success_criteria = get_default_success_criteria()

        db_session.add(new_suite)

        default_env_url = getattr(request, "designation", None)

        new_environment = Environment(
            name="Default Environment",
            url=default_env_url,
            interaction_type=new_bot.interaction_type,
            bot_id=new_bot.id,
            created_by=actor.get("id", "system"),
            last_updated_by=actor.get("id", "system"),
        )
        db_session.add(new_environment)
        db_session.commit()

    return BotReadResponse.model_validate(new_bot)


@with_db_session
def update_bot_by_id(request: BotUpdateRequest, bot_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, BotReadResponse]:
    get_bot = db_session.get(Bot, bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    get_bot = update_db_model_with_request(get_bot, request, db_session, actor)

    return BotReadResponse.model_validate(get_bot)


@with_db_session
def get_bot_by_id(bot_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, BotReadResponse]:
    get_bot = db_session.get(Bot, bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    return BotReadResponse.model_validate(get_bot)


@with_db_session
def delete_bot_by_id(bot_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, SuccessResponse]:
    get_bot = db_session.get(Bot, bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    db_session.delete(get_bot)
    db_session.commit()

    return SuccessResponse(message="Bot deleted successfully")


def _get_all_bots_internal(actor: dict, limit: int, page: int, db_session: Session) -> ListBotReadResponse:
    """Internal function to get all bots - used by other decorated functions."""
    offset = (page - 1) * limit
    get_bots = db_session.exec(
        select(Bot).order_by(Bot.created_at.desc()).limit(limit).offset(offset)
    ).all()
    count = db_session.exec(select(func.count()).select_from(Bot)).one()
    return ListBotReadResponse(
        data=[BotReadResponse.model_validate(bot) for bot in get_bots],
        pagination=PaginationData(items_len=count, limit=limit, page=page),
    )


# Legacy functions - redirected for backward compatibility
@with_db_session
def get_bots_by_user_id(user_id: str, actor: dict, limit: int, page: int, db_session: Session) -> ListBotReadResponse:
    """Single-tenant mode: Returns all bots regardless of user_id."""
    return _get_all_bots_internal(actor, limit, page, db_session)


@with_db_session
def get_bots_by_organization_id(organization_id: str, actor: dict, limit: int, page: int, db_session: Session) -> ListBotReadResponse:
    """Single-tenant mode: Returns all bots regardless of organization_id."""
    return _get_all_bots_internal(actor, limit, page, db_session)


@with_db_session
def transfer_bot(request, actor: dict, db_session: Session) -> Union[NotFoundResponse, BotReadResponse]:
    """Single-tenant mode: Bot transfer is not needed. Returns success."""
    get_bot = db_session.get(Bot, request.id)
    if not get_bot:
        return NotFoundResponse(Bot)
    return BotReadResponse.model_validate(get_bot)


@with_db_session
def get_transfer_bots(actor: dict, db_session: Session) -> Dict[str, list]:
    """Single-tenant mode: Returns all bots as 'personal' bots."""
    all_bots = db_session.exec(select(Bot)).all()
    return {
        "personal": [BotReadResponse.model_validate(bot) for bot in all_bots],
        "organization": [],
    }
