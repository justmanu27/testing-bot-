import csv
import re
import traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import StringIO
from typing import Dict, Union

from fastapi.responses import JSONResponse, Response
from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.utils import (
    DEFAULT_ITERATION_COUNT,
    DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT,
    DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS,
    DEFAULT_VARIANT_COUNT,
    detect_language,
    generate_chat_replay_json_from_prompts,
    generate_default_success_criteria,
    generate_replay_json_from_test_template,
    generate_tests_from_preset,
    get_ideal_variant,
    has_editor_permissions,
    has_viewer_permissions,
    make_agnostic_llm_request,
    send_alert,
    update_db_model_with_request,
)
from src.core.variants import match_variants_to_suite
from src.db import with_db_session
from src.models.api_schema import (
    AllSuiteReadResponse,
    BadRequestResponse,
    BaselineReadResponse,
    InvalidPermissionsResponse,
    ListAllSuiteReadResponse,
    ListSuiteAllBaselinesReadResponse,
    ListSuiteReadResponse,
    NotFoundResponse,
    PaginationData,
    SuccessResponse,
    SuiteAllBaselinesReadResponse,
    SuiteCreatePresetRequest,
    SuiteCreateRequest,
    SuiteCsvGenerateRequest,
    SuiteImportRequest,
    SuiteReadResponse,
    SuiteUpdateRequest,
)
from src.models.db_schema import Baseline, Bot, Suite, Test, Variant
from src.models.enums import (
    InteractionTypeEnum,
    SuitePresetEnum,
    SuiteStatusEnum,
)
from src.models.llm_evals import SuitePresetTestsResponse, TestName
from src.settings import logger
from src.utils import (
    get_default_success_criteria,
    get_security_policy_document,
    get_security_preset_success_criteria,
    get_test_name_from_replay_json_prompt,
)


@with_db_session
def get_all_baselines(suite_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListSuiteAllBaselinesReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    response_data = []

    for test in get_suite.tests:
        response_data.append(
            SuiteAllBaselinesReadResponse(
                test_id=test.id,
                test_name=test.name,
                baselines=[BaselineReadResponse.model_validate(baseline) for baseline in test.baselines],
            )
        )

    return ListSuiteAllBaselinesReadResponse(data=response_data)


@with_db_session
def get_variant_csv(suite_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, Response]:
    # Get suite and check permissions
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # First, scan through all variants to determine the maximum number of prompts
    count_max_prompts = 0
    variants_data = []

    for test in get_suite.tests:
        for variant in test.variants:
            prompts = []
            for event in variant.replay_json.get("events", []):
                if event.get("type") in ["keyup", "speak"]:
                    prompts.append(event.get("content"))

            if len(prompts) > count_max_prompts:
                count_max_prompts = len(prompts)

            variants_data.append((test.name, variant.language, prompts))

    # Create CSV in memory using StringIO and csv module
    output = StringIO()
    csv_writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL)

    # Generate header row
    header = ["Test Name", "Variant Language"]
    for i in range(count_max_prompts):
        header.append(f"Prompt {i+1}")

    # Write header
    csv_writer.writerow(header)

    # Write data rows
    for test_name, variant_language, prompts in variants_data:
        # Pad prompts list to match header length if needed
        padded_prompts = prompts + [""] * (count_max_prompts - len(prompts))
        row = [test_name, variant_language] + padded_prompts
        csv_writer.writerow(row)

    # Replace any non character or number with an underscore for filename
    formatted_suite_name = re.sub(r"[^a-zA-Z0-9]", "_", get_suite.name)

    # Return CSV response
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={formatted_suite_name}_variants.csv"},
    )


@with_db_session
def create_suite(request: SuiteCreateRequest, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteReadResponse]:
    get_bot = db_session.get(Bot, request.bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    if not has_editor_permissions(actor, get_bot):
        return InvalidPermissionsResponse()

    # set defaults for initial creation
    use_default_success_criteria = False
    if not request.default_success_criteria:
        use_default_success_criteria = True
        request.default_success_criteria = get_default_success_criteria()

    if not request.default_iteration_count:
        request.default_iteration_count = DEFAULT_ITERATION_COUNT
    if not request.default_variant_count:
        request.default_variant_count = DEFAULT_VARIANT_COUNT

    # We need to manually serialize the default_variant_language_settings
    default_variant_language_settings = None
    if request.default_variant_language_settings:
        default_variant_language_settings = [
            dict(language=s.language, count=s.count) for s in request.default_variant_language_settings
        ]

    new_suite = Suite.model_validate(
        request.model_dump(exclude={"default_variant_language_settings"})
        | {
            "created_by": actor.get("id", "unknown"),
            "last_updated_by": actor.get("id", "unknown"),
            "default_variant_language_settings": default_variant_language_settings,
            "status": SuiteStatusEnum.READY,
            "reporting_performance_threshold_percent": DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT,
            "reporting_performance_threshold_seconds": DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS,
            "default_baselines_enabled": True,
        }
    )

    # Check if either bot description exists or other suites exist
    # and if default_success_criteria is not provided
    if use_default_success_criteria and (get_bot.description or len(get_bot.suites) > 0):
        # if there are existing suites, pass that as context
        existing_suites_and_criteria = {suite.name: suite.default_success_criteria for suite in get_bot.suites}
        bot_description = get_bot.description or "No description provided."

        new_suite.default_success_criteria = generate_default_success_criteria(
            suite_name=new_suite.name,
            bot_description=bot_description,
            existing_suites_and_criteria=existing_suites_and_criteria,
        )

    db_session.add(new_suite)
    db_session.commit()
    db_session.refresh(new_suite)

    return SuiteReadResponse.model_validate(new_suite)


@with_db_session
def update_suite_by_id(request: SuiteUpdateRequest, suite_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    # Check that actor has permission to edit bot
    if not has_editor_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # if request default success criteria is set to empty
    if request.default_success_criteria == "":
        if get_suite.bot.description or len(get_suite.bot.suites) > 0:
            existing_suites_and_criteria = {
                suite.name: suite.default_success_criteria for suite in get_suite.bot.suites
            }
            bot_description = get_suite.bot.description or "No description provided."

            request.default_success_criteria = generate_default_success_criteria(
                suite_name=get_suite.name,
                bot_description=bot_description,
                existing_suites_and_criteria=existing_suites_and_criteria,
            )
        else:
            request.default_success_criteria = get_default_success_criteria()

    get_suite: Suite = update_db_model_with_request(get_suite, request, db_session, actor)

    # check if defaults are being changed, if so update tests that use the defaults
    if request.default_success_criteria is not None:
        for test in get_suite.tests:
            if test.use_default_success_criteria:
                test.success_criteria = request.default_success_criteria

    if request.default_iteration_count is not None:
        for test in get_suite.tests:
            if test.use_default_iteration_count:
                test.iteration_count = request.default_iteration_count

    if request.default_variant_count is not None or request.default_variant_language_settings is not None:
        variant_count = request.default_variant_count or get_suite.default_variant_count

        # ensure variant count is minimum of 1
        variant_count = max(variant_count, 1)

        # cap variant count to a reasonable maximum
        max_variant_count = 1000
        variant_count = min(variant_count, max_variant_count)

        # update the suite defaults
        get_suite.default_variant_count = variant_count
        if request.default_variant_language_settings:
            get_suite.default_variant_language_settings = [
                setting.model_dump() for setting in request.default_variant_language_settings
            ]

        # Update all Tests in the Suite
        test_ids_to_update = []

        for test in get_suite.tests:
            if test.use_default_variant_count:
                test.variant_count = variant_count
                test_ids_to_update.append(test.id)

        get_suite.status = SuiteStatusEnum.GENERATING_VARIANTS
        get_suite.status_info = "0"
        db_session.commit()

        if request.variant_language_settings_custom_instructions:
            custom_instructions = request.variant_language_settings_custom_instructions
        else:
            custom_instructions = None

        with ThreadPoolExecutor(max_workers=50) as executor:
            futures = []
            for test_id in test_ids_to_update:
                futures.append(executor.submit(parallel_variant_helper, test_id, custom_instructions, actor))

            total_futures = len(futures)
            completed_futures = 0

            for future in futures:
                future.result()
                completed_futures += 1
                # Update progress from 0 to 1
                progress = completed_futures / total_futures if total_futures > 0 else 1
                get_suite.status_info = f"{progress:.2f}"
                db_session.commit()

        # now completed, update the status
        get_suite.status = SuiteStatusEnum.READY
        get_suite.status_info = "1"

    db_session.commit()
    return SuiteReadResponse.model_validate(get_suite)


@with_db_session
def parallel_variant_helper(test_id: str, custom_instructions: str | None, actor: dict, db_session: Session) -> None:
    test = db_session.get(Test, test_id)
    match_variants_to_suite(test, custom_instructions, actor, db_session)


@with_db_session
def get_suite_by_id(suite_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuiteReadResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    return SuiteReadResponse.model_validate(get_suite)


@with_db_session
def delete_suite_by_id(suite_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, SuccessResponse]:
    get_suite = db_session.get(Suite, suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_editor_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    db_session.delete(get_suite)
    db_session.commit()

    return SuccessResponse(message="Suite deleted successfully")


@with_db_session
def get_all_suites(actor: dict, db_session: Session) -> ListAllSuiteReadResponse:
    # get all bots for the actor
    if actor.get("org_id"):
        get_bots = db_session.exec(select(Bot).where(Bot.organization_id == actor.get("org_id"))).all()
    elif actor.get("id"):
        get_bots = db_session.exec(select(Bot).where(Bot.user_id == actor.get("id"))).all()

    # get all suites for the bots
    data = []
    for bot in get_bots:
        data.append(
            AllSuiteReadResponse(
                bot_id=bot.id,
                bot_name=bot.name,
                suites=[SuiteReadResponse.model_validate(suite) for suite in bot.suites],
            )
        )

    return ListAllSuiteReadResponse(data=data)


@with_db_session
def get_suites_by_bot_id(bot_id: str, actor: dict, limit: int, page: int, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListSuiteReadResponse]:
    get_bot = db_session.get(Bot, bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    if not has_viewer_permissions(actor, get_bot):
        return InvalidPermissionsResponse()

    # We should set default values for new fields added to the table
    for suite in get_bot.suites:
        if not suite.status:
            suite.status = SuiteStatusEnum.READY
        if not suite.reporting_performance_threshold_percent:
            suite.reporting_performance_threshold_percent = DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT
        if not suite.reporting_performance_threshold_seconds:
            suite.reporting_performance_threshold_seconds = DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS
        if suite.default_baselines_enabled is None:
            suite.default_baselines_enabled = True

        db_session.commit()

    offset = (page - 1) * limit
    get_suites = db_session.exec(
        select(Suite).where(Suite.bot_id == bot_id).order_by(Suite.created_at.desc()).limit(limit).offset(offset)
    ).all()

    return ListSuiteReadResponse(
        data=[SuiteReadResponse.model_validate(suite) for suite in get_suites],
        pagination=PaginationData(items_len=len(get_bot.suites), limit=limit, page=page),
    )


@with_db_session
def create_suite_preset(request: SuiteCreatePresetRequest, actor: dict, db_session: Session) -> Union[NotFoundResponse, BadRequestResponse, SuiteReadResponse]:
    # get existing variant for bot where number of questions asked is greater than 1
    get_bot = db_session.get(Bot, request.bot_id)

    if not get_bot:
        return NotFoundResponse(Bot)

    # Check that either policy_document or preset is provided
    if not request.policy_document and not request.preset:
        return BadRequestResponse(message="No policy document or preset provided.")

    # get ideal variant
    get_variant = get_ideal_variant(get_bot)

    # Get policy document, success criteria, and name
    success_criteria = get_default_success_criteria()
    policy_document = None
    suite_name = None

    # For SECURITY preset
    if request.preset == SuitePresetEnum.SECURITY:
        policy_document = get_security_policy_document()
        success_criteria = get_security_preset_success_criteria()
        if not request.name:
            suite_name = "Safety and Security"

    # For Custom (no preset)
    if not request.preset:
        policy_document = request.policy_document
        # todo: generate success criteria from policy document
        success_criteria = get_default_success_criteria()
        # todo: generate name from policy document
        if not request.name:
            suite_name = "Custom Suite"

    # Create new suite
    new_suite = Suite(
        created_by=actor.get("id", "unknown"),
        last_updated_by=actor.get("id", "unknown"),
        policy_document=policy_document,
        default_success_criteria=success_criteria,
        name=suite_name,
        bot_id=request.bot_id,
        default_baselines_enabled=True,
        description="Generated via Preset.",
    )
    db_session.add(new_suite)
    db_session.commit()
    db_session.refresh(new_suite)

    # Generate list of test names + policy snippets based on preset and number of tests
    if get_bot.description:
        bot_information = get_bot.description
    elif get_bot.suites:
        exising_suite_names_and_criteria = {}
        for suite in get_bot.suites:
            exising_suite_names_and_criteria[suite.name] = suite.default_success_criteria

        bot_information = "Existing Test Suites: " + ", ".join(
            f"{name}:{criteria}" for name, criteria in exising_suite_names_and_criteria.items()
        )
    else:
        bot_information = "No bot information provided."

    tests_to_create: SuitePresetTestsResponse = generate_tests_from_preset(
        request.preset, request.number_of_tests, bot_information
    )

    for test_template in tests_to_create.tests:
        # Create new test in the suite
        new_test = Test(
            name=test_template.test_name,
            suite_id=new_suite.id,
            success_criteria=new_suite.default_success_criteria,
            use_default_success_criteria=True,
            iteration_count=new_suite.default_iteration_count,
            use_default_iteration_count=True,
            variant_count=new_suite.default_variant_count,
            use_default_variant_count=True,
            policy_snippet=test_template.policy_snippet,
            created_by=actor.get("id", "unknown"),
            last_updated_by=actor.get("id", "unknown"),
        )
        db_session.add(new_test)
        db_session.commit()
        db_session.refresh(new_test)

        # Generate new replay_json using the test_template
        new_replay_json = generate_replay_json_from_test_template(
            get_variant.replay_json, test_template, request.number_of_prompts_per_test
        )

        # Create new variant in the test
        new_variant = Variant.model_validate(
            {
                "test_id": new_test.id,
                "replay_json": new_replay_json or {},
                "interaction_type": get_variant.interaction_type,
            }
            | {"created_by": actor.get("id", "unknown"), "last_updated_by": actor.get("id", "unknown")}
        )
        db_session.add(new_variant)

    db_session.commit()

    return SuiteReadResponse.model_validate(new_suite)


@with_db_session
def create_suite_csv_generate(request: SuiteCsvGenerateRequest, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, JSONResponse, SuiteReadResponse]:
    # need to have custom error catching due to it being a form request
    try:
        # check permissions
        get_bot = db_session.get(Bot, request.bot_id)
        if not get_bot:
            return NotFoundResponse(Bot)
        if not has_editor_permissions(actor, get_bot):
            return InvalidPermissionsResponse()

        if not get_bot.interaction_type:
            get_bot.interaction_type = InteractionTypeEnum.CHAT
            db_session.commit()

        # Parse the CSV with fallback encodings
        try:
            csv_data = request.file.file.read().decode("utf-8")
        except UnicodeDecodeError:
            # Rewind the file pointer
            request.file.file.seek(0)
            try:
                # Try with cp1252 (common for Windows-created files)
                csv_data = request.file.file.read().decode("cp1252")
            except UnicodeDecodeError:
                # Rewind again and try with latin-1 as a last resort
                request.file.file.seek(0)
                csv_data = request.file.file.read().decode("latin-1")

        csv_file = StringIO(csv_data)
        reader = csv.reader(csv_file)

        csv_body = [row for row in reader]

        # check if should be creating new suite
        if not request.suite_id:
            # Generate default success criteria (if needed)
            default_success_criteria = get_default_success_criteria()
            if get_bot.description or len(get_bot.suites) > 0:
                default_success_criteria = generate_default_success_criteria(
                    suite_name=request.name,
                    bot_description=get_bot.description,
                    existing_suites_and_criteria={
                        suite.name: suite.default_success_criteria for suite in get_bot.suites
                    },
                )

            # create a new suite
            get_suite = Suite(
                name=request.name or f"Generated Suite {datetime.now(timezone.utc).strftime('%Y-%m-%d')}",
                bot_id=request.bot_id,
                created_by=actor.get("id", "unknown"),
                last_updated_by=actor.get("id", "unknown"),
                status=SuiteStatusEnum.GENERATING_SUITE,
                status_info="0",
                default_success_criteria=default_success_criteria,
                default_iteration_count=DEFAULT_ITERATION_COUNT,
                default_variant_count=DEFAULT_VARIANT_COUNT,
                reporting_performance_threshold_percent=DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT,
                reporting_performance_threshold_seconds=DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS,
                default_baselines_enabled=True,
                description="Generated via CSV.",
            )

            db_session.add(get_suite)
            db_session.commit()
            db_session.refresh(get_suite)
        else:
            # otherwise get the existing suite
            get_suite = db_session.get(Suite, request.suite_id)
            if not get_suite:
                return NotFoundResponse(Suite)

        total_num_tests = len(csv_body)
        completed_num_tests = 0

        # Get the ideal variant to copy from bot (only for chat)
        if get_bot.interaction_type == InteractionTypeEnum.CHAT:
            ideal_variant = get_ideal_variant(get_bot)

            # if no ideal variant, return error
            if not ideal_variant:
                return JSONResponse(status_code=403, content={"status": "No ideal variant found."})
        else:
            ideal_variant = None

        # Now we can generate the tests
        for row in csv_body:
            # remove any empty cells
            row = [cell.strip() for cell in row if cell.strip()]

            # skip if length is 0
            if len(row) == 0:
                continue

            # generate test name
            first_message = row[0]

            messages = [
                {"role": "system", "content": get_test_name_from_replay_json_prompt()},
                {"role": "user", "content": first_message},
            ]
            test_name_response: TestName = make_agnostic_llm_request(messages, TestName)

            # Create new test in the suite
            new_test = Test(
                suite_id=get_suite.id,
                name=test_name_response.name,
                success_criteria=get_suite.default_success_criteria,
                use_default_success_criteria=True,
                iteration_count=get_suite.default_iteration_count,
                use_default_iteration_count=True,
                variant_count=get_suite.default_variant_count,
                use_default_variant_count=True,
                created_by=actor.get("id", "unknown"),
                last_updated_by=actor.get("id", "unknown"),
            )
            db_session.add(new_test)
            db_session.commit()
            db_session.refresh(new_test)

            # Create new variant in the test
            new_replay_json = generate_chat_replay_json_from_prompts(ideal_variant.replay_json, row)

            variant_language = detect_language(new_replay_json)

            new_variant = Variant(
                test_id=new_test.id,
                replay_json=new_replay_json,
                language=variant_language,
                interaction_type=get_bot.interaction_type,
                created_by=actor.get("id", "unknown"),
                last_updated_by=actor.get("id", "unknown"),
            )
            db_session.add(new_variant)
            db_session.commit()
            db_session.refresh(new_variant)

            # Update the suite status
            completed_num_tests += 1
            get_suite.status_info = f"{completed_num_tests / total_num_tests:.2f}"
            db_session.commit()

        # Update the suite status
        get_suite.status = SuiteStatusEnum.READY
        get_suite.status_info = "1"
        db_session.commit()

        return SuiteReadResponse.model_validate(get_suite)

    except Exception as e:
        send_alert(f"Error generating suite from CSV: {e}\n\n```{traceback.format_exc()}```")
        logger.error(f"Error generating suite from CSV: {e}\n\n{traceback.format_exc()}")
        return JSONResponse(status_code=500, content={"status": str(e)})


@with_db_session
def import_suite_by_id(request: SuiteImportRequest, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, JSONResponse, SuiteReadResponse]:
    get_suite = db_session.get(Suite, request.suite_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not has_editor_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # ensure the target bot has a valid variant
    get_target_bot = db_session.get(Bot, request.target_bot_id)

    if not get_target_bot:
        return NotFoundResponse(Bot)

    ideal_variant = get_ideal_variant(get_target_bot)

    if not ideal_variant:
        return JSONResponse(status_code=403, content={"status": "Target bot has no ideal variant."})

    # Create a new suite in the target bot
    new_suite = Suite(
        created_by=actor.get("id", "unknown"),
        last_updated_by=actor.get("id", "unknown"),
        name=get_suite.name,
        status=SuiteStatusEnum.GENERATING_SUITE,
        status_info="0",
        bot_id=request.target_bot_id,
        default_success_criteria=get_suite.default_success_criteria,
        default_iteration_count=get_suite.default_iteration_count,
        default_variant_count=get_suite.default_variant_count,
        default_variant_language_settings=get_suite.default_variant_language_settings,
        policy_document=get_suite.policy_document,
        default_baselines_enabled=get_suite.default_baselines_enabled,
        description=get_suite.description,
    )
    db_session.add(new_suite)
    db_session.commit()
    db_session.refresh(new_suite)

    # keep track of total progress
    total_test_count = len(get_suite.tests)
    completed_test_count = 0

    # For each test in the source suite, create a new test in the new one
    for test in get_suite.tests:
        new_test = Test(
            created_by=actor.get("id", "unknown"),
            last_updated_by=actor.get("id", "unknown"),
            suite_id=new_suite.id,
            name=test.name,
            success_criteria=test.success_criteria,
            use_default_success_criteria=test.use_default_success_criteria,
            iteration_count=test.iteration_count,
            use_default_iteration_count=test.use_default_iteration_count,
            variant_count=test.variant_count,
            use_default_variant_count=test.use_default_variant_count,
            policy_snippet=test.policy_snippet,
            full_run_enabled=test.full_run_enabled,
        )
        db_session.add(new_test)
        db_session.commit()
        db_session.refresh(new_test)

        # for each variant in the test, create a variant for the new test
        for variant in test.variants:
            # convert the replay_json using the ideal variant
            prompts = []
            for event in variant.replay_json.get("events", []):
                if event.get("type") == "keyup":
                    if event.get("content"):
                        prompts.append(event.get("content"))

            new_replay_json = generate_chat_replay_json_from_prompts(ideal_variant.replay_json, prompts)

            new_variant = Variant(
                created_by=actor.get("id", "unknown"),
                last_updated_by=actor.get("id", "unknown"),
                test_id=new_test.id,
                replay_json=new_replay_json,
                language=variant.language,
                interaction_type=variant.interaction_type,
            )
            db_session.add(new_variant)

        # for each baseline in the test, create a baseline from the new test
        # only if include baselines is true
        if request.include_baselines:
            for baseline in test.baselines:
                new_baseline = Baseline(
                    created_by=actor.get("id", "unknown"),
                    last_updated_by=actor.get("id", "unknown"),
                    test_id=new_test.id,
                    name=baseline.name,
                    html_blob=baseline.html_blob,
                    conversation_json=baseline.conversation_json,
                )
                db_session.add(new_baseline)

        # update the suite status
        completed_test_count += 1
        new_suite.status_info = f"{completed_test_count/total_test_count:.3f}"
        db_session.commit()

    # Update the suite status
    new_suite.status = SuiteStatusEnum.READY
    new_suite.status_info = "1"
    db_session.commit()

    # return the new suite
    return SuiteReadResponse.model_validate(new_suite)
