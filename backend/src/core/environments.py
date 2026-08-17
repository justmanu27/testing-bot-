import base64
import json
import os
from datetime import datetime, timezone
from typing import Dict, Union

from cryptography.hazmat.backends import default_backend
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from fastapi.responses import JSONResponse
from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.redis_client import (
    delete_environment_status as redis_delete_environment_status,
    set_environment_status as redis_set_environment_status,
)
from src.core.utils import (
    clean_up_replay_json,
    has_editor_permissions,
    has_viewer_permissions,
    send_alert,
    update_db_model_with_request,
)
from src.db import with_db_session
from src.models.api_schema import (
    AuthReplayRequest,
    AuthReplayResponse,
    EnvironmentCreateRequest,
    EnvironmentReadResponse,
    EnvironmentStatusReadResponse,
    EnvironmentUpdateRequest,
    InvalidPermissionsResponse,
    ListEnvironmentReadResponse,
    NotFoundResponse,
    PaginationData,
    SuccessResponse,
)
from src.models.db_schema import Bot, Environment
from src.models.enums import EnvironmentStatusEnum, InteractionTypeEnum
from src.settings import logger, settings


def sync_environment_status(environment: Environment) -> None:
    """Update the environment status in Redis."""
    try:
        redis_set_environment_status(environment.id, environment.status)
    except Exception as e:
        logger.exception(f"Error updating environment status for environment {environment.id}: {e}")


def remove_environment_status(environment: Environment) -> None:
    """Remove the environment status from Redis."""
    try:
        redis_delete_environment_status(environment.id)
    except Exception as e:
        logger.exception(f"Error removing environment status for environment {environment.id}: {e}")


@with_db_session
def create_environment(request: EnvironmentCreateRequest, actor: dict, db_session: Session) -> Union[InvalidPermissionsResponse, EnvironmentReadResponse]:
    get_bot = db_session.get(Bot, request.bot_id)

    if not has_editor_permissions(actor, get_bot):
        return InvalidPermissionsResponse()

    # if no interaction type passed, default to chat
    if not request.interaction_type:
        request.interaction_type = InteractionTypeEnum.CHAT

    new_environment = Environment.model_validate(
        request.model_dump()
        | {
            "created_by": actor.get("id", "unknown"),
            "last_updated_by": actor.get("id", "unknown"),
            "status": EnvironmentStatusEnum.ACTIVE,
        }
    )
    db_session.add(new_environment)
    db_session.commit()
    db_session.refresh(new_environment)

    return EnvironmentReadResponse.model_validate(new_environment)


@with_db_session
def update_environment_by_id(request: EnvironmentUpdateRequest, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, EnvironmentReadResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_editor_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    get_environment: Environment = update_db_model_with_request(get_environment, request, db_session, actor)
    response = EnvironmentReadResponse.model_validate(get_environment)

    if get_environment.auth_replay_data:
        response.has_auth_replay = True
    else:
        response.has_auth_replay = False

    return response


@with_db_session
def suspend_environment_by_id(environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, EnvironmentReadResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_editor_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    get_environment.status = EnvironmentStatusEnum.SUSPENDED
    get_environment.status_last_changed_at = datetime.now(timezone.utc)
    get_environment.status_last_changed_by = actor.get("id", "unknown")
    db_session.commit()

    sync_environment_status(get_environment)

    return EnvironmentReadResponse.model_validate(get_environment)


@with_db_session
def resume_environment_by_id(environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, EnvironmentReadResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_editor_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    get_environment.status = EnvironmentStatusEnum.ACTIVE
    get_environment.status_last_changed_at = datetime.now(timezone.utc)
    get_environment.status_last_changed_by = actor.get("id", "unknown")
    db_session.commit()

    sync_environment_status(get_environment)

    return EnvironmentReadResponse.model_validate(get_environment)


@with_db_session
def get_environment_by_id(environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, EnvironmentReadResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_viewer_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    # if no status on environment, set it
    if get_environment.status is None:
        get_environment.status = EnvironmentStatusEnum.ACTIVE
    db_session.commit()

    response = EnvironmentReadResponse.model_validate(get_environment)

    if get_environment.auth_replay_data:
        response.has_auth_replay = True
    else:
        response.has_auth_replay = False

    return response


@with_db_session
def get_environment_status_by_id(environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, EnvironmentStatusReadResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)
    return EnvironmentStatusReadResponse.model_validate(get_environment)


@with_db_session
def delete_environment_by_id(environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_editor_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    remove_environment_status(get_environment)

    db_session.delete(get_environment)
    db_session.commit()

    return SuccessResponse(message="Environment deleted successfully")


@with_db_session
def get_environments_by_bot_id(bot_id: str, actor: dict, limit: int, page: int, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListEnvironmentReadResponse]:
    get_bot = db_session.get(Bot, bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    if not has_viewer_permissions(actor, get_bot):
        return InvalidPermissionsResponse()

    # Set all environments status if they are not already set
    for environment in get_bot.environments:
        if environment.status is None:
            environment.status = EnvironmentStatusEnum.ACTIVE
    db_session.commit()

    # Get the environments
    offset = (page - 1) * limit
    get_environments = db_session.exec(
        select(Environment)
        .where(Environment.bot_id == bot_id)
        .order_by(Environment.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    # append bool for if has auth replay, but don't return the data
    environment_data = []
    for environment in get_environments:
        new_env = EnvironmentReadResponse.model_validate(environment)
        if environment.auth_replay_data:
            new_env.has_auth_replay = True
        else:
            new_env.has_auth_replay = False
        environment_data.append(new_env)

    return ListEnvironmentReadResponse(
        data=environment_data,
        pagination=PaginationData(items_len=len(get_bot.environments), limit=limit, page=page),
    )


def _get_encryption_key() -> bytes:
    return base64.b64decode(settings.encryption_key)


def encrypt_auth_json(auth_json: dict) -> str:
    # convert to JSON string
    json_data = json.dumps(auth_json).encode("utf-8")

    # pad to ensure multiple of 128 bits
    padder = padding.PKCS7(128).padder()
    padded_data = padder.update(json_data) + padder.finalize()

    # generate random 128 bit initialization vector
    iv = os.urandom(16)

    # create cipher and encrypt data
    cipher = Cipher(algorithms.AES(_get_encryption_key()), modes.CBC(iv), backend=default_backend())
    encryptor = cipher.encryptor()
    encrypted_data = encryptor.update(padded_data) + encryptor.finalize()

    # encode to base64 to store in database
    return base64.b64encode(iv + encrypted_data).decode("utf-8")


def decrypt_auth_json(auth_data: str) -> dict:
    # decode from base64
    raw_data = base64.b64decode(auth_data.encode("utf-8"))

    # extract IV (first 16 bytes) and encrypted data
    iv = raw_data[:16]
    encrypted_data = raw_data[16:]

    # create cipher and decrypt data
    cipher = Cipher(algorithms.AES(_get_encryption_key()), modes.CBC(iv), backend=default_backend())
    decryptor = cipher.decryptor()
    decrypted_padded_data = decryptor.update(encrypted_data) + decryptor.finalize()

    # Unpad the data
    unpadder = padding.PKCS7(128).unpadder()
    unpadded_data = unpadder.update(decrypted_padded_data) + unpadder.finalize()

    # Convert bytes to JSON
    return json.loads(unpadded_data.decode("utf-8"))


@with_db_session
def create_auth_replay(request: AuthReplayRequest, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, JSONResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_editor_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    # clean replay_json
    request.auth_replay_json = clean_up_replay_json(request.auth_replay_json)

    # encrypt auth_replay_json
    auth_replay_data = encrypt_auth_json(request.auth_replay_json)

    # attatch it to environment
    get_environment.auth_replay_data = auth_replay_data
    db_session.commit()

    return JSONResponse(content={"message": "OK"}, status_code=200)


@with_db_session
def update_auth_replay(request: AuthReplayRequest, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, JSONResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_editor_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    # encrypt auth_replay_json
    auth_replay_data = encrypt_auth_json(request.auth_replay_json)

    # attatch it to environment
    get_environment.auth_replay_data = auth_replay_data
    db_session.commit()

    return JSONResponse(content={"message": "OK"}, status_code=200)


@with_db_session
def get_auth_replay(environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, AuthReplayResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_viewer_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    if not get_environment.auth_replay_data:
        return NotFoundResponse(AuthReplayResponse)

    # decrypt auth_replay_data
    replay_json = decrypt_auth_json(get_environment.auth_replay_data)

    # clean the replay_json
    cleaned_replay_json = clean_up_replay_json(replay_json)

    # re-encrypt the replay_json and update the environment
    get_environment.auth_replay_data = encrypt_auth_json(cleaned_replay_json)
    db_session.commit()

    return AuthReplayResponse(auth_replay_json=cleaned_replay_json)
