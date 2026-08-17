import traceback
from datetime import datetime, timezone
from typing import Dict, List, Optional, Union

from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.redis_client import (
    create_suite_run_concurrency,
    delete_suite_run_concurrency,
    get_suite_run_concurrency,
)
from src.core.schedules import delete_local_schedule
from src.core.utils import (
    bubble_up_status,
    has_viewer_permissions,
    make_agnostic_llm_request,
    send_alert,
    update_db_model_with_request,
)
from src.db import with_db_session
from src.models.api_schema import (
    BadRequestResponse,
    InvalidPermissionsResponse,
    ListSuiteRunReadResponse,
    NotFoundResponse,
    PaginationData,
    SuccessResponse,
    SuiteRunCreateRequest,
    SuiteRunExecuteRequest,
    SuiteRunReadResponse,
    SuiteRunRebaselineRequest,
    SuiteRunUpdateRequest,
)
from src.models.db_schema import (
    Baseline,
    Bot,
    Environment,
    Evaluation,
    Suite,
    SuiteRun,
    SuiteRunSchedule,
    Test,
    TestRun,
    Variant,
    VariantRun,
)
from src.models.enums import RunStatusEnum, SuiteStatusEnum
from src.models.llm_evals import FailureCategories, FailureClassification
from src.settings import logger, settings
from src.utils import (
    get_classify_failure_category_prompt,
    get_failure_categories_prompt,
)


def inner_compute_failure_categories(
    failed_evaluations: List[Evaluation], failure_categories: FailureCategories
) -> List[Dict]:
    # create the category object
    categories = {
        category.id: {
            "name": category.name,
            "description": category.description,
            "evaluations": [],
        }
        for category in failure_categories.categories
    }

    for evaluation in failed_evaluations:
        # see which category the evaluation belongs to
        messages = [
            {"role": "system", "content": get_classify_failure_category_prompt(failure_categories.categories)},
            {
                "role": "user",
                "content": (
                    f"Evaluation Conversation: {evaluation.conversation_json}\n\nFailure Reason:"
                    f" {evaluation.status_info}"
                ),
            },
        ]

        response: FailureClassification = make_agnostic_llm_request(messages, FailureClassification)

        timestamp = evaluation.completed_at or evaluation.created_at
        variant_run: VariantRun = evaluation.variant_run
        variant: Variant = variant_run.variant

        # add the evaluation to the category
        categories[response.category_id]["evaluations"].append(
            {
                "id": evaluation.id,
                "variant_run_id": variant_run.id,
                "test_run_id": variant_run.test_run_id,
                "variant_language": variant.language,
                "timestamp": timestamp.astimezone(timezone.utc).isoformat() if timestamp else None,
                "test_name": variant_run.test_run.test.name,
                "failure_summary": evaluation.status_info,
            }
        )

    final_categories = [c for c in categories.values() if len(c["evaluations"]) > 0]
    return final_categories


def compute_failure_categories(suite_run: SuiteRun, db_session: Session) -> None:
    # get all evaluations that failed
    failed_evaluations: List[Evaluation] = []

    for test_run in suite_run.test_runs:
        for variant_run in test_run.variant_runs:
            for evaluation in variant_run.evaluations:
                if evaluation.status == RunStatusEnum.FAIL:
                    failed_evaluations.append(evaluation)

    # If not evaluations failed, then return early
    if len(failed_evaluations) == 0:
        return

    user_content = "The following are Evaluations that failed:\n\n\n\n".join(
        [f"{i + 1}) {e.status_info}" for i, e in enumerate(failed_evaluations)]
    )

    messages = [
        {"role": "system", "content": get_failure_categories_prompt()},
        {
            "role": "user",
            "content": user_content,
        },
    ]

    failure_categories = make_agnostic_llm_request(messages, FailureCategories, "openai", "gpt-5.2")

    suite_run.failure_categories = inner_compute_failure_categories(failed_evaluations, failure_categories)
    db_session.commit()


@with_db_session
def recalculate_categories(
    suite_run_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteRunReadResponse]:
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    # if no has_viewer_permissions, return InvalidPermissionsResponse
    if not has_viewer_permissions(actor, get_suite_run.environment.bot):
        return InvalidPermissionsResponse()

    compute_failure_categories(get_suite_run, db_session)
    return SuiteRunReadResponse.model_validate(get_suite_run)


def create_suite_run_concurrency_limit(suite_run: SuiteRun) -> None:
    """Creates the suite run concurrency limit in Redis."""
    try:
        create_suite_run_concurrency(suite_run.id, suite_run.concurrency_limit or 1)
    except Exception as e:
        logger.exception(f"Error creating suite run concurrency limit for suite run {suite_run.id}: {e}")


def delete_suite_run_concurrency_limit(suite_run: SuiteRun) -> None:
    """Deletes the suite run concurrency limit from Redis."""
    try:
        delete_suite_run_concurrency(suite_run.id)
    except Exception as e:
        logger.exception(f"Error deleting suite run concurrency limit for suite run {suite_run.id}: {e}")


def get_suite_run_concurrency_count(suite_run: SuiteRun) -> int:
    """Get current concurrency count from Redis."""
    # If suite run is not running, return 0
    if suite_run.status != RunStatusEnum.RUNNING:
        return 0

    try:
        data = get_suite_run_concurrency(suite_run.id)
        return data.get("active_count", 0) if data else 0
    except Exception as e:
        logger.exception(f"Error getting suite run concurrency count for suite run {suite_run.id}: {e}")
        return 0


def get_total_evaluations(suite: Suite) -> int:
    return sum(test.iteration_count * test.variant_count if test.full_run_enabled else 0 for test in suite.tests)


def queue_evaluation_jobs(events: List[dict], max_concurrency: int) -> None:
    """Queue evaluation jobs for processing by puppeteer workers."""
    from src.core.queue import add_evaluation_jobs_sync

    try:
        jobs_added = add_evaluation_jobs_sync(events, max_concurrency)
        logger.info(f"Successfully queued {jobs_added} evaluation jobs")
    except Exception as e:
        logger.error(f"Error queuing evaluation jobs: {e} \n\n{traceback.format_exc()}")
        send_alert(f"Error queuing evaluation jobs: {e}")


@with_db_session
def execute_suite_run(
    request: SuiteRunExecuteRequest, actor: dict, db_session: Session
) -> Union[BadRequestResponse, InvalidPermissionsResponse, SuiteRunReadResponse]:
    # If the schedule does not exist but is passed in, delete the schedule and return
    if request.schedule_id:
        get_schedule = db_session.get(SuiteRunSchedule, request.schedule_id)
        if not get_schedule:
            delete_local_schedule(request.schedule_id)
            return BadRequestResponse(message="Schedule not found")

    suite = db_session.get(Suite, request.suite_id)

    if not has_viewer_permissions(actor, suite.bot):
        return InvalidPermissionsResponse()

    if not request.concurrency_limit:
        request.concurrency_limit = 10

    events_to_send = []

    # Create the Suite Run
    new_suite_run = SuiteRun(
        suite_id=request.suite_id,
        environment_id=request.environment_id,
        initiation_type=request.initiation_type,
        status=RunStatusEnum.RUNNING,
        created_by=actor.get("id", "unknown"),
        last_updated_by=actor.get("id", "unknown"),
        execution_environment="cloud",
        total_evaluations=get_total_evaluations(suite),
        completed_evaluations=0,
        concurrency_limit=request.concurrency_limit,
    )
    db_session.add(new_suite_run)
    db_session.commit()
    db_session.refresh(new_suite_run)

    # create suite run concurrency limit
    create_suite_run_concurrency_limit(new_suite_run)

    # update schedule's last_run_at
    if request.schedule_id:
        schedule = db_session.get(SuiteRunSchedule, request.schedule_id)
        schedule.last_run_at = datetime.now(timezone.utc)
        schedule.count_past_runs = schedule.count_past_runs + 1 if schedule.count_past_runs is not None else 1
        db_session.commit()

    # For each Test in the Suite, create Test Run
    for test in suite.tests:
        # skip disabled Tests
        if not test.full_run_enabled:
            continue

        new_test_run = TestRun(
            suite_run_id=new_suite_run.id,
            test_id=test.id,
            environment_id=request.environment_id,
            initiation_type=request.initiation_type,
            status=RunStatusEnum.RUNNING,
            created_by=actor.get("id", "unknown"),
            last_updated_by=actor.get("id", "unknown"),
        )
        db_session.add(new_test_run)
        db_session.commit()
        db_session.refresh(new_test_run)

        # For each Variant in the Test, create Variant Run
        for variant in test.variants:
            new_variant_run = VariantRun(
                test_run_id=new_test_run.id,
                variant_id=variant.id,
                initiation_type=request.initiation_type,
                status=RunStatusEnum.RUNNING,
                created_by=actor.get("id", "unknown"),
                last_updated_by=actor.get("id", "unknown"),
            )
            db_session.add(new_variant_run)
            db_session.commit()
            db_session.refresh(new_variant_run)

            # For the iteration count, add an event to send to SQS
            for iteration_number in range(test.iteration_count):
                events_to_send.append(
                    {
                        "suite_id": request.suite_id,
                        "test_id": test.id,
                        "variant_id": variant.id,
                        "environment_id": request.environment_id,
                        "suite_run_id": new_suite_run.id,
                        "test_run_id": new_test_run.id,
                        "variant_run_id": new_variant_run.id,
                        "actor": actor,
                        "initiation_type": request.initiation_type,
                        "iteration_number": iteration_number,
                        "concurrency_limit": request.concurrency_limit,
                    }
                )

    # Queue all evaluation jobs
    logger.info(f"Queuing {len(events_to_send)} evaluation jobs for Suite Run {new_suite_run.id}")
    queue_evaluation_jobs(events_to_send, request.concurrency_limit)

    # Return response
    return SuiteRunReadResponse.model_validate(new_suite_run)


@with_db_session
def create_suite_run(
    request: SuiteRunCreateRequest, actor: dict, db_session: Session
) -> Union[InvalidPermissionsResponse, SuiteRunReadResponse]:
    environment = db_session.get(Environment, request.environment_id)

    if not has_viewer_permissions(actor, environment.bot):
        return InvalidPermissionsResponse()

    suite = db_session.get(Suite, request.suite_id)

    new_suite_run = SuiteRun.model_validate(
        request.model_dump()
        | {
            "status": RunStatusEnum.RUNNING,
            "created_by": actor.get("id", "unknown"),
            "last_updated_by": actor.get("id", "unknown"),
            "execution_environment": actor.get("id", "unknown"),
            "total_evaluations": get_total_evaluations(suite),
            "completed_evaluations": 0,
            "concurrency_limit": request.concurrency_limit or 10,
        }
    )
    db_session.add(new_suite_run)
    db_session.commit()
    db_session.refresh(new_suite_run)

    return SuiteRunReadResponse.model_validate(new_suite_run)


@with_db_session
def get_suite_run_by_id(
    suite_run_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteRunReadResponse]:
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    if not has_viewer_permissions(actor, get_suite_run.environment.bot):
        return InvalidPermissionsResponse()

    response = SuiteRunReadResponse.model_validate(get_suite_run)
    response.concurrency_count = get_suite_run_concurrency_count(get_suite_run)

    # fill out test name for each test run
    for test_run in response.test_runs:
        if not test_run.test_name:
            test_run.test_name = db_session.get(Test, test_run.test_id).name

    return response


@with_db_session
def update_suite_run_by_id(
    suite_run_id: str, request: SuiteRunUpdateRequest, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteRunReadResponse]:
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    if not has_viewer_permissions(actor, get_suite_run.environment.bot):
        return InvalidPermissionsResponse()

    get_suite_run = update_db_model_with_request(get_suite_run, request, db_session, actor)

    return SuiteRunReadResponse.model_validate(get_suite_run)


@with_db_session
def get_suite_runs_by_suite_id(
    suite_id: str, actor: dict, environment_id: Optional[str], limit: int, page: int, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListSuiteRunReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    db_query = select(SuiteRun).where(SuiteRun.suite_id == suite_id)
    num_all_suite_runs = len(get_suite.suite_runs)

    if environment_id:
        db_query = db_query.where(SuiteRun.environment_id == environment_id)
        num_all_suite_runs = len(db_session.exec(db_query).all())

    offset = (page - 1) * limit
    get_suite_runs = db_session.exec(db_query.order_by(SuiteRun.created_at.desc()).limit(limit).offset(offset)).all()
    response = ListSuiteRunReadResponse(
        data=[SuiteRunReadResponse.model_validate(suite_run) for suite_run in get_suite_runs],
        pagination=PaginationData(items_len=num_all_suite_runs, page=page, limit=limit),
    )
    for suite_run in response.data:
        suite_run.concurrency_count = get_suite_run_concurrency_count(suite_run)
    return response


@with_db_session
def get_suite_runs_by_environment_id(
    environment_id: str, actor: dict, limit: int, page: int, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListSuiteRunReadResponse]:
    get_environment = db_session.get(Environment, environment_id)

    if not get_environment:
        return NotFoundResponse(Environment)

    if not has_viewer_permissions(actor, get_environment.bot):
        return InvalidPermissionsResponse()

    offset = (page - 1) * limit
    get_suite_runs = db_session.exec(
        select(SuiteRun)
        .where(SuiteRun.environment_id == environment_id)
        .order_by(SuiteRun.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    response = ListSuiteRunReadResponse(
        data=[SuiteRunReadResponse.model_validate(suite_run) for suite_run in get_suite_runs],
        pagination=PaginationData(items_len=len(get_environment.suite_runs), page=page, limit=limit),
    )
    for suite_run in response.data:
        suite_run.concurrency_count = get_suite_run_concurrency_count(suite_run)
    return response


@with_db_session
def suite_run_stop_by_id(
    suite_run_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteRunReadResponse]:
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    if not has_viewer_permissions(actor, get_suite_run.environment.bot):
        return InvalidPermissionsResponse()

    # If suite run is not running, return
    if get_suite_run.status not in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
        return SuiteRunReadResponse.model_validate(get_suite_run)

    get_suite_run.status = RunStatusEnum.STOPPED
    get_suite_run.status_info = "Stopped by user."
    get_suite_run.completed_at = datetime.now(timezone.utc)
    get_suite_run.last_updated_at = datetime.now(timezone.utc)
    get_suite_run.last_updated_by = actor.get("id", "unknown")

    # update all test runs still running
    for test_run in get_suite_run.test_runs:
        if test_run.status in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
            test_run.status = RunStatusEnum.STOPPED
            test_run.status_info = "Stopped by user."
            test_run.completed_at = datetime.now(timezone.utc)
            test_run.last_updated_at = datetime.now(timezone.utc)
            test_run.last_updated_by = actor.get("id", "unknown")

    db_session.commit()

    # delete suite run concurrency limit
    delete_suite_run_concurrency_limit(get_suite_run)

    return SuiteRunReadResponse.model_validate(get_suite_run)


@with_db_session
def delete_suite_run_by_id(
    suite_run_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    if not has_viewer_permissions(actor, get_suite_run.environment.bot):
        return InvalidPermissionsResponse()

    db_session.delete(get_suite_run)
    db_session.commit()

    # delete suite run concurrency limit
    delete_suite_run_concurrency_limit(get_suite_run)

    return SuccessResponse(message="Suite run deleted successfully")


@with_db_session
def stop_all_suite_runs(actor: dict, db_session: Session) -> Union[InvalidPermissionsResponse, SuccessResponse]:
    # get all bots for the actor
    if actor.get("org_id"):
        get_bots = db_session.exec(select(Bot).where(Bot.organization_id == actor.get("org_id"))).all()
    else:
        get_bots = db_session.exec(select(Bot).where(Bot.user_id == actor.get("id"))).all()

    # ensure actor has viewer permissions for all bots
    for bot in get_bots:
        if not has_viewer_permissions(actor, bot):
            return InvalidPermissionsResponse()

    # go through running suite runs for the bot and stop them
    for bot in get_bots:
        for environment in bot.environments:
            get_running_suite_runs = db_session.exec(
                select(SuiteRun).where(
                    SuiteRun.environment_id == environment.id, SuiteRun.status == RunStatusEnum.RUNNING
                )
            ).all()

            for suite_run in get_running_suite_runs:
                suite_run.status = RunStatusEnum.STOPPED
                suite_run.status_info = "Stopped by user"
                suite_run.completed_at = datetime.now(timezone.utc)
                suite_run.last_updated_at = datetime.now(timezone.utc)
                suite_run.last_updated_by = actor.get("id", "unknown")

                # update all test runs still running
                for test_run in suite_run.test_runs:
                    if test_run.status in [RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]:
                        test_run.status = RunStatusEnum.STOPPED
                        test_run.status_info = "Stopped by user."
                        test_run.completed_at = datetime.now(timezone.utc)
                        test_run.last_updated_at = datetime.now(timezone.utc)
                        test_run.last_updated_by = actor.get("id", "unknown")

                # delete suite run concurrency limit
                delete_suite_run_concurrency_limit(suite_run)

    db_session.commit()
    return SuccessResponse(message="All suite runs stopped successfully")


@with_db_session
def rebaseline_suite_run_by_id(
    suite_run_id: str, request: SuiteRunRebaselineRequest, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteRunReadResponse]:
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    if not has_viewer_permissions(actor, get_suite_run.environment.bot):
        return InvalidPermissionsResponse()

    # set the suite status to rebaselining
    get_suite: Suite = get_suite_run.suite
    get_suite.status = SuiteStatusEnum.REBASELINING
    get_suite.status_info = "0"
    db_session.commit()

    # go through all test run in the suite run and rebaseline the tests
    completed_tests = 0
    total_tests = len(get_suite_run.test_runs)
    for test_run in get_suite_run.test_runs:
        get_test: Test = test_run.test
        baselines_to_add = []

        # get the main variant run (based on which variant was created first)
        main_variant = db_session.exec(
            select(Variant).where(Variant.test_id == get_test.id).order_by(Variant.created_at.asc())
        ).first()

        for variant_run in test_run.variant_runs:
            skip_add_baseline = False
            variant: Variant = variant_run.variant

            # If we are doing main language only, we can skip all other variant runs
            if request.main_language_only and variant.id != main_variant.id:
                skip_add_baseline = True

            bubble_evaluation = None

            for evaluation in variant_run.evaluations:
                # Only allow pass or fail evaluations (all others should be ignored by default)
                if evaluation.status not in [RunStatusEnum.PASS, RunStatusEnum.FAIL]:
                    continue

                # if we are doing failures only, we can skip any pass evaluations
                if request.failures_only and evaluation.status == RunStatusEnum.PASS:
                    skip_add_baseline = True

                # for any FAIL evaluations, we should make them as PASS
                if evaluation.status == RunStatusEnum.FAIL:
                    evaluation.status = RunStatusEnum.PASS
                    evaluation.status_info = "Suite was rebaselined, and therefore passes automatically."
                    bubble_evaluation = evaluation

                # create the new baseline
                if not skip_add_baseline:
                    new_baseline = Baseline(
                        name=(
                            "Rebaseline -"
                            f" {len(baselines_to_add)+1} ({datetime.now(timezone.utc).strftime('%Y-%m-%d')})"
                        ),
                        html_blob=evaluation.html_blob,
                        conversation_json=evaluation.conversation_json,
                        test_id=get_test.id,
                        language=variant.language,
                        created_by=actor.get("id", "unknown"),
                        last_updated_by=actor.get("id", "unknown"),
                    )
                    baselines_to_add.append(new_baseline)

            # after the last evaluation for this variant run we should bubble up the status
            if bubble_evaluation:
                bubble_up_status(bubble_evaluation)
                logger.info(f"Bubbled up status for {get_test.name}")

        # potentially delete existing baselines
        if request.replace_existing and len(baselines_to_add) > 0:
            logger.info(f"Deleting existing baselines for {get_test.name}")
            for baseline in get_test.baselines:
                db_session.delete(baseline)
                db_session.commit()
            db_session.refresh(get_test)

        # add the baselines
        for baseline in baselines_to_add:
            db_session.add(baseline)
            db_session.commit()
            db_session.refresh(baseline)

            logger.info(f"Added baseline {baseline.name} for {get_test.name}")

        # update the suite status info
        completed_tests += 1
        get_suite.status_info = f"{completed_tests/total_tests:.3f}"
        db_session.commit()

    # update the suite status
    get_suite.status = SuiteStatusEnum.READY
    get_suite.status_info = "1"
    db_session.commit()

    return SuiteRunReadResponse.model_validate(get_suite_run)


@with_db_session
def rebubble_up_status(
    suite_run_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, SuiteRunReadResponse]:
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    return SuiteRunReadResponse.model_validate(get_suite_run)
