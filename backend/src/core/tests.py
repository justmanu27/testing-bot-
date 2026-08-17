from typing import Dict, Union

from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.utils import (
    ensure_test_name_unique,
    has_editor_permissions,
    has_viewer_permissions,
    make_agnostic_llm_request,
    update_db_model_with_request,
)
from src.core.variants import match_variants_to_suite, simple_change_variant_count
from src.db import with_db_session
from src.models.api_schema import (
    BadRequestResponse,
    InvalidPermissionsResponse,
    ListTestReadResponse,
    NotFoundResponse,
    PaginationData,
    RecentTestRuns,
    SuccessResponse,
    TestCreateRequest,
    TestNameCreateRequest,
    TestNameReadResponse,
    TestReadResponse,
    TestUpdateRequest,
)
from src.models.db_schema import Suite, Test, TestRun
from src.models.llm_evals import TestName
from src.utils import (
    get_test_name_from_html_prompt,
    get_test_name_from_replay_json_prompt,
)


@with_db_session
def create_test(
    request: TestCreateRequest, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, TestReadResponse]:
    get_suite = db_session.get(Suite, request.suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_editor_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # ensure unique name
    request.name = ensure_test_name_unique(request.name, [test.name for test in get_suite.tests])

    new_test = Test.model_validate(
        (
            request.model_dump()
            | {
                "created_by": actor.get("id", "unknown"),
                "last_updated_by": actor.get("id", "unknown"),
                "success_criteria": get_suite.default_success_criteria,
                "use_default_success_criteria": True,
                "iteration_count": get_suite.default_iteration_count,
                "use_default_iteration_count": True,
                "variant_count": get_suite.default_variant_count,
                "use_default_variant_count": True,
            }
        )
    )
    db_session.add(new_test)
    db_session.commit()
    db_session.refresh(new_test)

    return TestReadResponse.model_validate(new_test)


@with_db_session
def update_test_by_id(
    request: TestUpdateRequest, test_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, TestReadResponse]:
    get_test = db_session.get(Test, test_id)

    if not get_test:
        return NotFoundResponse(Test)

    if not has_editor_permissions(actor, get_test.suite.bot):
        return InvalidPermissionsResponse()

    # ensure unique name
    if request.name and request.name != get_test.name:
        request.name = ensure_test_name_unique(request.name, [test.name for test in get_test.suite.tests])

    # if suite_id being changed, check has permission
    if request.suite_id and request.suite_id != get_test.suite_id:
        get_new_suite = db_session.get(Suite, request.suite_id)
        if not get_new_suite:
            return NotFoundResponse(Suite)
        if not has_editor_permissions(actor, get_new_suite.bot):
            return InvalidPermissionsResponse()

    get_test: Test = update_db_model_with_request(get_test, request, db_session, actor)

    # Check if update to defaults
    if request.use_default_success_criteria:
        get_test.success_criteria = get_test.suite.default_success_criteria
    if request.use_default_iteration_count:
        get_test.iteration_count = get_test.suite.default_iteration_count
    if request.use_default_variant_count:
        get_test.variant_count = get_test.suite.default_variant_count
        # match the test variants to the suite defaults
        match_variants_to_suite(get_test, None, actor, db_session)

    # Check if update to variant_count (and custom count)
    if not get_test.use_default_variant_count and get_test.variant_count != len(get_test.variants):
        # ensure variant count is minimum of 1
        if get_test.variant_count < 1:
            get_test.variant_count = 1

        # cap variant count to a reasonable maximum
        max_variant_count = 100
        get_test.variant_count = min(get_test.variant_count, max_variant_count)

        # update variants to add/remove as needed
        simple_change_variant_count(get_test, None, actor, db_session)

    # recommit changes for defaults
    db_session.commit()

    return TestReadResponse.model_validate(get_test)


@with_db_session
def get_test_by_id(
    test_id: str, actor: dict, environment_id: str | None, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, TestReadResponse]:
    get_test = db_session.get(Test, test_id)

    if not get_test:
        return NotFoundResponse(Test)

    if not has_viewer_permissions(actor, get_test.suite.bot):
        return InvalidPermissionsResponse()

    response = TestReadResponse.model_validate(get_test)

    # set baselines_enabled to suite default
    response.baselines_enabled = get_test.suite.default_baselines_enabled

    if environment_id:
        # Get the test runs for the test in the environment
        get_test_runs = db_session.exec(
            select(TestRun)
            .where(TestRun.test_id == test_id)
            .where(TestRun.environment_id == environment_id)
            .order_by(TestRun.created_at.desc())
            .limit(11)
        ).all()
        response.recent_test_runs = [RecentTestRuns.model_validate(test_run) for test_run in get_test_runs]

    return response


@with_db_session
def delete_test_by_id(
    test_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    get_test = db_session.get(Test, test_id)

    if not get_test:
        return NotFoundResponse(Test)

    if not has_editor_permissions(actor, get_test.suite.bot):
        return InvalidPermissionsResponse()

    db_session.delete(get_test)
    db_session.commit()

    return SuccessResponse(message="Test deleted successfully")


@with_db_session
def get_tests_by_suite_id(
    suite_id: str,
    actor: dict,
    environment_id: str | None,
    limit: int,
    page: int,
    db_session: Session,
) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListTestReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    offset = (page - 1) * limit
    get_tests = db_session.exec(
        select(Test).where(Test.suite_id == suite_id).order_by(Test.created_at.desc()).limit(limit).offset(offset)
    ).all()
    get_tests = [TestReadResponse.model_validate(test) for test in get_tests]

    # if environment passed, populate the recent test runs
    if environment_id:
        for test in get_tests:
            get_test_runs = db_session.exec(
                select(TestRun)
                .where(TestRun.test_id == test.id)
                .where(TestRun.environment_id == environment_id)
                .order_by(TestRun.created_at.desc())
                .limit(11)
            ).all()
            test.recent_test_runs = [RecentTestRuns.model_validate(test_run) for test_run in get_test_runs]

    return ListTestReadResponse(
        data=get_tests,
        pagination=PaginationData(items_len=len(get_suite.tests), limit=limit, page=page),
    )


@with_db_session
def create_test_name(
    request: TestNameCreateRequest, actor: dict, db_session: Session
) -> Union[BadRequestResponse, TestNameReadResponse]:
    if not request.html_blob and not request.replay_json:
        return BadRequestResponse(message="html_blob or replay_json is required")

    # if replay_json, use that instead of html blob
    if request.replay_json:
        user_prompt = ""
        for event in request.replay_json["events"]:
            if event["type"] == "keyup":
                user_prompt = event.get("content", "")
                break

        if not user_prompt:
            # if no user prompt, send back filler name
            return TestNameReadResponse(name="Untitled Test")

        messages = [
            {"role": "system", "content": get_test_name_from_replay_json_prompt()},
            {"role": "user", "content": user_prompt},
        ]

    else:
        user_prompt = f"HTML: {request.html_blob}"

        if request.suite_id:
            get_suite = db_session.get(Suite, request.suite_id)
            # make sure suite exists and user has permissions, if so get list of test names
            if get_suite and has_editor_permissions(actor, get_suite.bot):
                get_tests = db_session.exec(select(Test).where(Test.suite_id == request.suite_id)).all()
                user_prompt = (
                    "You should not repeat any test names from already existing ones, but should generate a unique one"
                    " instead. Here are the current test names: "
                    + ", ".join([test.name for test in get_tests])
                    + "\n\n"
                    + user_prompt
                )

        messages = [
            {"role": "system", "content": get_test_name_from_html_prompt()},
            {"role": "user", "content": user_prompt},
        ]

    response: TestName = make_agnostic_llm_request(messages, TestName)

    return TestNameReadResponse(name=response.name)
