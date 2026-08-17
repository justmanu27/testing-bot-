from typing import Dict, Union

from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.utils import (
    bubble_up_status,
    get_expected_questions_from_replay_json,
    has_editor_permissions,
    has_viewer_permissions,
    parse_conversation_dict_from_html,
    restructure_conversation_json,
    update_db_model_with_request,
)
from src.db import with_db_session
from src.models.api_schema import (
    BaselineCreateRequest,
    BaselineReadResponse,
    BaselineUpdateRequest,
    InvalidPermissionsResponse,
    ListBaselineReadResponse,
    NotFoundResponse,
    PaginationData,
    SuccessResponse,
)
from src.models.db_schema import Baseline, Bot, Environment, Evaluation, Test, Variant
from src.models.enums import RunStatusEnum
from src.models.llm_evals import HTMLParseGuide, ParseResponse


@with_db_session
def create_baseline(request: BaselineCreateRequest, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, BaselineReadResponse]:
    test = db_session.get(Test, request.test_id)
    if not test:
        return NotFoundResponse(Test)

    if not has_editor_permissions(actor, test.suite.bot):
        return InvalidPermissionsResponse()

    # If no name passed, generate one
    if not request.name:
        # If there are no other existing baselines, use "Original Baseline" as name
        if len(test.baselines) == 0:
            request.name = "Original Baseline"
        else:
            request.name = f"Baseline {len(test.baselines) + 1}"

    # If creating baseline from exisiting evaluation
    if request.evaluation_id:
        evaluation = db_session.get(Evaluation, request.evaluation_id)
        if not evaluation:
            return NotFoundResponse(Evaluation)

        variant: Variant = evaluation.variant_run.variant

        # Set evaluation status to Pass since overridden, then set outer containers as Pass as well
        evaluation.status = RunStatusEnum.PASS
        evaluation.status_info = (
            f"This Evaluation was overriden as a pass, with a new Baseline ({request.name}) created from it."
        )

        # Bubble up status
        bubble_up_status(evaluation)

        new_baseline = Baseline(
            created_by=actor.get("id", "unknown"),
            last_updated_by=actor.get("id", "unknown"),
            name=request.name,
            test_id=request.test_id,
            html_blob=evaluation.html_blob,
            conversation_json=evaluation.conversation_json,
            language=variant.language,
        )
    elif request.html_blob:
        # if html_blob is provided, we assume that replay_json is also provided
        if request.replay_json:
            expected_questions = get_expected_questions_from_replay_json(request.replay_json)
        else:
            expected_questions = None

        # try to find any environment in the bot
        bot: Bot = test.suite.bot
        environment: Environment = bot.environments[0]
        if environment.html_guide:
            html_guide = HTMLParseGuide.model_validate(environment.html_guide)
        else:
            html_guide = None

        # populate conversation json
        parse_response: ParseResponse = parse_conversation_dict_from_html(
            request.html_blob, expected_questions, html_guide
        )
        conversation = restructure_conversation_json(parse_response.conversation)
        environment.html_guide = parse_response.html_guide.model_dump()

        conversation_json = conversation.model_dump()

        new_baseline = Baseline(
            created_by=actor.get("id", "unknown"),
            last_updated_by=actor.get("id", "unknown"),
            name=request.name,
            test_id=request.test_id,
            html_blob=request.html_blob,
            cleaned_html=parse_response.cleaned_html,
            conversation_json=conversation_json,
        )

    else:
        raise ValueError("Either evaluation_id or html_blob must be provided.")

    db_session.add(new_baseline)
    db_session.commit()
    db_session.refresh(new_baseline)

    return BaselineReadResponse.model_validate(new_baseline)


@with_db_session
def get_baseline_by_id(baseline_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, BaselineReadResponse]:
    get_baseline = db_session.get(Baseline, baseline_id)

    if not get_baseline:
        return NotFoundResponse(Baseline)

    if not has_viewer_permissions(actor, get_baseline.test.suite.bot):
        return InvalidPermissionsResponse()

    return BaselineReadResponse.model_validate(get_baseline)


@with_db_session
def delete_baseline_by_id(baseline_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    get_baseline = db_session.get(Baseline, baseline_id)

    if not get_baseline:
        return NotFoundResponse(Baseline)

    if not has_editor_permissions(actor, get_baseline.test.suite.bot):
        return InvalidPermissionsResponse()

    db_session.delete(get_baseline)
    db_session.commit()

    return SuccessResponse(message="Baseline deleted successfully")


@with_db_session
def get_baselines_by_test_id(test_id: str, actor: dict, limit: int, page: int, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListBaselineReadResponse]:
    get_test = db_session.get(Test, test_id)

    if not get_test:
        return NotFoundResponse(Test)

    if not has_viewer_permissions(actor, get_test.suite.bot):
        return InvalidPermissionsResponse()

    offset = (page - 1) * limit
    get_baselines = db_session.exec(
        select(Baseline)
        .where(Baseline.test_id == test_id)
        .order_by(Baseline.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    return ListBaselineReadResponse(
        data=[BaselineReadResponse.model_validate(baseline) for baseline in get_baselines],
        pagination=PaginationData(items_len=len(get_test.baselines), limit=limit, page=page),
    )


@with_db_session
def update_baseline_by_id(baseline_id: str, request: BaselineUpdateRequest, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, BaselineReadResponse]:
    get_baseline = db_session.get(Baseline, baseline_id)

    if not get_baseline:
        return NotFoundResponse(Baseline)

    if not has_editor_permissions(actor, get_baseline.test.suite.bot):
        return InvalidPermissionsResponse()

    get_baseline = update_db_model_with_request(get_baseline, request, db_session, actor)

    db_session.commit()
    db_session.refresh(get_baseline)

    return BaselineReadResponse.model_validate(get_baseline)
