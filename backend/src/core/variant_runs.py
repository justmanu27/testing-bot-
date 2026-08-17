from datetime import datetime, timezone
from typing import Dict, Union

from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.utils import has_viewer_permissions, send_alert
from src.db import with_db_session
from src.models.api_schema import (
    InvalidPermissionsResponse,
    NotFoundResponse,
    SuccessResponse,
    VariantRunCreateRequest,
    VariantRunReadResponse,
)
from src.models.db_schema import TestRun, VariantRun
from src.models.enums import RunStatusEnum
from src.settings import logger


@with_db_session
def create_variant_run(request: VariantRunCreateRequest, actor: dict, db_session: Session) -> Union[InvalidPermissionsResponse, VariantRunReadResponse]:
    get_test_run = db_session.get(TestRun, request.test_run_id)

    if not has_viewer_permissions(actor, get_test_run.environment.bot):
        return InvalidPermissionsResponse()

    new_variant_run = VariantRun.model_validate(
        request.model_dump()
        | {
            "status": RunStatusEnum.RUNNING,
            "created_by": actor.get("id", "unknown"),
            "last_updated_by": actor.get("id", "unknown"),
        }
    )
    db_session.add(new_variant_run)
    db_session.commit()
    db_session.refresh(new_variant_run)

    return VariantRunReadResponse.model_validate(new_variant_run)


@with_db_session
def get_variant_run_by_id(variant_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, VariantRunReadResponse]:
    get_variant_run = db_session.get(VariantRun, variant_run_id)

    if not get_variant_run:
        return NotFoundResponse(VariantRun)

    if not has_viewer_permissions(actor, get_variant_run.test_run.environment.bot):
        return InvalidPermissionsResponse()

    return VariantRunReadResponse.model_validate(get_variant_run)


@with_db_session
def variant_run_stop_by_id(variant_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, VariantRunReadResponse]:
    send_alert(f"variant run called to stop directly by id {variant_run_id}!")

    get_variant_run = db_session.get(VariantRun, variant_run_id)

    if not get_variant_run:
        return NotFoundResponse(VariantRun)

    if not has_viewer_permissions(actor, get_variant_run.test_run.environment.bot):
        return InvalidPermissionsResponse()

    # if the variant run is not running, log an error and return
    if get_variant_run.status != RunStatusEnum.RUNNING:
        logger.error(f"variant run {variant_run_id} called to stop, but is not running!")
        send_alert(f"<!channel> variant run {variant_run_id} called to stop, but is not running!")
        return VariantRunReadResponse.model_validate(get_variant_run)

    # log an alert if called to stop while evaluating
    if get_variant_run.status == RunStatusEnum.EVALUATING:
        logger.error(f"variant run {variant_run_id} called to stop, but is evaluating!")
        send_alert(f"<!channel> variant run {variant_run_id} called to stop, but is evaluating!")

    get_variant_run.status = RunStatusEnum.STOPPED
    get_variant_run.status_info = "Stopped by user."
    get_variant_run.last_updated_at = datetime.now(timezone.utc)
    get_variant_run.last_updated_by = actor.get("id", "unknown")

    # update all evaluations in variant run to stopped
    for evaluation in get_variant_run.evaluations:
        if evaluation.status in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
            evaluation.status = RunStatusEnum.STOPPED
            evaluation.status_info = "Stopped by user."
            evaluation.last_updated_at = datetime.now(timezone.utc)
            evaluation.last_updated_by = actor.get("id", "unknown")

    db_session.commit()

    return VariantRunReadResponse.model_validate(get_variant_run)


@with_db_session
def variant_run_stop_by_variant_id(variant_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, VariantRunReadResponse]:
    send_alert(f"variant run called to stop by variant id {variant_id}!")

    # get a single variant run by searching for running variant runs with the same variant_id
    get_variant_run = db_session.exec(
        select(VariantRun).where(VariantRun.variant_id == variant_id).where(VariantRun.status == RunStatusEnum.RUNNING)
    ).first()

    if not get_variant_run:
        return NotFoundResponse(VariantRun)

    if not has_viewer_permissions(actor, get_variant_run.test_run.environment.bot):
        return InvalidPermissionsResponse()

    get_variant_run.status = RunStatusEnum.STOPPED
    get_variant_run.status_info = "Stopped by user."
    get_variant_run.last_updated_at = datetime.now(timezone.utc)
    get_variant_run.last_updated_by = actor.get("id", "unknown")

    # update all evaluations in variant run to stopped
    for evaluation in get_variant_run.evaluations:
        evaluation.status = RunStatusEnum.STOPPED
        evaluation.status_info = "Stopped by user."
        evaluation.last_updated_at = datetime.now(timezone.utc)
        evaluation.last_updated_by = actor.get("id", "unknown")

    db_session.commit()

    return VariantRunReadResponse.model_validate(get_variant_run)


@with_db_session
def variant_run_delete_by_variant_id(variant_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    # get the variant runs by searching for running variant runs with the same variant_id
    get_variant_runs = db_session.exec(
        select(VariantRun).where(VariantRun.variant_id == variant_id).where(VariantRun.status == RunStatusEnum.RUNNING)
    ).all()

    if not get_variant_runs:
        return NotFoundResponse(VariantRun)

    if not has_viewer_permissions(actor, get_variant_runs[0].test_run.environment.bot):
        return InvalidPermissionsResponse()

    for variant_run in get_variant_runs:
        db_session.delete(variant_run)

    db_session.commit()

    return SuccessResponse(message="Variant runs deleted successfully")


@with_db_session
def delete_variant_run_by_id(variant_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    get_variant_run = db_session.get(VariantRun, variant_run_id)

    if not get_variant_run:
        return NotFoundResponse(VariantRun)

    if not has_viewer_permissions(actor, get_variant_run.test_run.environment.bot):
        return InvalidPermissionsResponse()

    db_session.delete(get_variant_run)
    db_session.commit()

    return SuccessResponse(message="Variant run deleted successfully")
