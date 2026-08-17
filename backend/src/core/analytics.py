import csv
import json
import re
import zipfile
from datetime import datetime, timedelta, timezone
from io import BytesIO, StringIO
from typing import Any, Dict, List, Optional, Union

import pytz
import requests
from croniter import croniter
from dateutil.relativedelta import relativedelta
from fastapi.responses import Response, StreamingResponse
from sqlmodel import SQLModel, and_, distinct, exists, func, not_, select
from sqlmodel.orm.session import Session

from src.core.redis_client import (
    get_cached_analytics,
    set_cached_analytics,
)
from src.core.utils import (
    DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT,
    DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS,
    calculate_boxplot_points,
    calculate_performance_buckets,
    generate_csv,
    has_viewer_permissions,
    send_alert,
)
from src.db import with_db_session
from src.models.api_schema import (
    InvalidPermissionsResponse,
    NotFoundResponse,
    OverviewAll,
    OverviewAllBot,
    OverviewAllSuite,
    OverviewCurrentlyRunning,
    OverviewCurrentlyRunningSub,
    OverviewRecentlyCompletedSub,
    OverviewScheduledSuiteRuns,
    OverviewScheduledSuiteRunsSub,
    OverviewSuspend,
    OverviewSuspendBot,
    OverviewSuspendEnvironment,
    ReportEvaluationError,
    ReportFailureSection,
    ReportFailureTest,
    ReportImprovementSection,
    ReportImprovementTest,
    ReportOverviewSection,
    ReportPerformanceEvaluation,
    ReportPerformanceSection,
    ReportPerformanceTest,
    ReportRegressionTest,
    ReportResponse,
    ReportTestData,
    TrendingPerformance,
    TrendingPerformanceBoxes,
    TrendingSuccess,
    TrendingSuccessStatuses,
    TrendingUsage,
    UsageEvaluationsFlagged,
    UsageLanguage,
    UsageNumericalCounts,
    UsageTimeSaved,
    UsageTimeSavedEntry,
    UsageTimeSavedSub,
)
from src.models.db_schema import (
    Bot,
    Environment,
    EvaluationRecord,
    Suite,
    SuiteRun,
    Test,
    TestRun,
    VariantRun,
)
from src.models.enums import (
    AnalyticsCacheTypeEnum,
    EnvironmentStatusEnum,
    ReportingConfigurationEnum,
    RunStatusEnum,
)
from src.settings import logger, settings


def fetch_result_from_cache(primary_key: str, type: AnalyticsCacheTypeEnum) -> Optional[Dict]:
    """Fetch cached analytics result from Redis."""
    try:
        cache_key = f"{primary_key}:{type}"
        result = get_cached_analytics(type.value, cache_key)
        return result
    except Exception as e:
        logger.exception(f"Error fetching result from cache for primary key {primary_key} type {type}: {e}")
        return None


def store_result_in_cache(primary_key: str, type: AnalyticsCacheTypeEnum, result: SQLModel) -> None:
    """Store analytics result in Redis cache with 1 hour TTL."""
    try:
        cache_key = f"{primary_key}:{type}"
        # Store as JSON with 1 hour expiry
        set_cached_analytics(type.value, cache_key, json.loads(result.model_dump_json()), ttl_seconds=3600)
    except Exception as e:
        logger.exception(f"Error storing result in cache for primary key {primary_key} type {type}: {e}")


@with_db_session
def get_report_failure_categories_csv(suite_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, Response]:
    # get the suite run from request
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    get_suite: Suite = get_suite_run.suite

    # check if the actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    failure_categories = get_suite_run.failure_categories

    # Create CSV in memory using StringIO and csv module
    output = StringIO()
    csv_writer = csv.writer(output, quoting=csv.QUOTE_ALL)

    # Write header row
    csv_writer.writerow(
        [
            "Category Name",
            "Category Description",
            "Variant Language",
            "Timestamp",
            "Test Name",
            "Failure Summary",
            "Link",
        ]
    )

    # Write data rows - flatten the nested structure
    for category in failure_categories:
        category_name = category.get("name", "")
        category_description = category.get("description", "")

        # If category has no evaluations, skip it
        if not category.get("evaluations"):
            continue

        # Otherwise write a row for each evaluation in this category
        for evaluation in category.get("evaluations", []):
            csv_writer.writerow(
                [
                    category_name,
                    category_description,
                    evaluation.get("variant_language", ""),
                    evaluation.get("timestamp", ""),
                    evaluation.get("test_name", ""),
                    evaluation.get("failure_summary", ""),
                    (
                        f"http://bottest.ai/app/tests?bot_id={get_suite.bot_id}"
                        f"&suite_id={get_suite.id}"
                        f"&environment_id={get_suite_run.environment_id}"
                        f"&test_run_id={evaluation.get('test_run_id', '')}"
                        f"&variant_run_id={evaluation.get('variant_run_id', '')}"
                        f"&evaluation_id={evaluation.get('id', '')}&view_test_run=true"
                    ),
                ]
            )

    # Format the filename
    formatted_suite_name = re.sub(r"[^a-zA-Z0-9]", "_", get_suite_run.id)
    filename = f"{formatted_suite_name}_failures.csv"

    # Return CSV response
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@with_db_session
def get_success_data_cached(suite_id: str, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TrendingSuccess]:
    # get the suite and environment from request
    get_suite = db_session.get(Suite, suite_id)
    get_environment = db_session.get(Environment, environment_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not get_environment:
        return NotFoundResponse(Environment)

    # check if the actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get the cached success data
    cache_result = fetch_result_from_cache(f"{suite_id}#{environment_id}", AnalyticsCacheTypeEnum.SUCCESS)

    if cache_result:
        return TrendingSuccess.model_validate(cache_result)
    else:
        return NotFoundResponse(TrendingSuccess)


@with_db_session
def get_success_data(suite_id: str, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TrendingSuccess]:
    # get the suite and environment from request
    get_suite = db_session.get(Suite, suite_id)
    get_environment = db_session.get(Environment, environment_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not get_environment:
        return NotFoundResponse(Environment)

    # check if the actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get the past 10 suite runs for the environment
    get_suite_runs = db_session.exec(
        select(SuiteRun)
        .where(and_(SuiteRun.suite_id == suite_id, SuiteRun.environment_id == environment_id))
        .order_by(SuiteRun.created_at.desc())
        .limit(10)
    ).all()

    evaluations_performed = []
    # initialize test statuses (one for each status in enum) with 0s as their data
    test_statuses = [
        TrendingSuccessStatuses(name=name, data=[0 for _ in range(len(get_suite_runs))]) for name in RunStatusEnum
    ]
    evaluation_pass_rates = []

    for i, suite_run in enumerate(get_suite_runs):
        # keep track of number of evaluations per suite_run
        evaluation_count = 0
        # keep track of evaluation pass rates
        evaluation_passes = 0

        for test_run in suite_run.test_runs:
            for variant_run in test_run.variant_runs:
                for evaluation in variant_run.evaluations:
                    # increment passes counter
                    if evaluation.status == RunStatusEnum.PASS:
                        evaluation_passes += 1

                # add total number of evaluations
                evaluation_count += len(variant_run.evaluations)

            # in each test run, mark which status it was
            for status in test_statuses:
                if status.name == test_run.status:
                    status.data[i] += 1

        # append the evaluation count for the suite run
        evaluations_performed.append(evaluation_count)
        # append the evaluation pass rates for the suite run
        if evaluation_count != 0:
            evaluation_pass_rates.append(evaluation_passes / evaluation_count * 100)
        else:
            evaluation_pass_rates.append(0)

    # remove unused statuses (where no tests in suite runs had that status)
    final_test_statuses = []
    for test_status in test_statuses:
        if sum(test_status.data) > 0:
            final_test_statuses.append(test_status)

    response = TrendingSuccess(
        suite_id=suite_id,
        suite_name=get_suite.name,
        environment_id=environment_id,
        environment_name=get_environment.name,
        suite_run_ids=[suite_run.id for suite_run in get_suite_runs],
        suite_run_names=[
            suite_run.name or suite_run.created_at.strftime("%Y-%m-%d %H:%M:%S") for suite_run in get_suite_runs
        ],
        evaluations_performed=evaluations_performed,
        test_statuses=final_test_statuses,
        evaluation_pass_rates=evaluation_pass_rates,
        timestamps=[suite_run.created_at for suite_run in get_suite_runs],
    )

    # cache the result
    store_result_in_cache(f"{suite_id}#{environment_id}", AnalyticsCacheTypeEnum.SUCCESS, response)

    return response


@with_db_session
def get_performance_data_cached(suite_id: str, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TrendingPerformance]:
    # get the suite and environment from request
    get_suite = db_session.get(Suite, suite_id)
    get_environment = db_session.get(Environment, environment_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not get_environment:
        return NotFoundResponse(Environment)

    # check if the actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get the cached performance data
    cache_result = fetch_result_from_cache(f"{suite_id}#{environment_id}", AnalyticsCacheTypeEnum.PERFORMANCE)

    if cache_result:
        return TrendingPerformance.model_validate(cache_result)
    else:
        return NotFoundResponse(TrendingPerformance)


@with_db_session
def get_performance_data(suite_id: str, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TrendingPerformance]:
    # get the suite and environment from request
    get_suite = db_session.get(Suite, suite_id)
    get_environment = db_session.get(Environment, environment_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not get_environment:
        return NotFoundResponse(Environment)

    # check if the actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get the past 10 suite runs for the environment
    get_suite_runs = db_session.exec(
        select(SuiteRun)
        .where(and_(SuiteRun.suite_id == suite_id, SuiteRun.environment_id == environment_id))
        .order_by(SuiteRun.created_at.desc())
        .limit(10)
    ).all()

    performance_boxes = []
    suite_run_ids = []
    suite_run_names = []
    completion_times = []

    for suite_run in get_suite_runs:
        # get ids, names, and completion times
        suite_run_ids.append(suite_run.id)

        suite_run_name = suite_run.name or suite_run.created_at.strftime("%Y-%m-%d %H:%M:%S")
        suite_run_names.append(suite_run_name)

        if suite_run.completed_at:
            completion_time = (suite_run.completed_at - suite_run.created_at).total_seconds()
            completion_times.append(completion_time)
        else:
            completion_times.append(0)

        # store all runtimes
        suite_runtimes = []
        for test_run in suite_run.test_runs:
            for variant_run in test_run.variant_runs:
                for evaluation in variant_run.evaluations:
                    # if the evaluation has separated times, use that
                    if evaluation.replayed_elapsed_seconds_separated:
                        for time in evaluation.replayed_elapsed_seconds_separated:
                            suite_runtimes.append(time)

                    # otherwise, we should just average it based on number of responses
                    elif (
                        evaluation.conversation_json
                        and evaluation.conversation_json.get("messages")
                        and evaluation.replayed_elapsed_seconds
                    ):
                        total_responses = 0

                        for message in evaluation.conversation_json.get("messages", []):
                            if message.get("role") == "bot":
                                total_responses += 1

                        if total_responses > 0:
                            suite_runtimes.append(evaluation.replayed_elapsed_seconds / total_responses)

        # calculate boxplot points
        values = calculate_boxplot_points(suite_runtimes)

        performance_boxes.append(
            TrendingPerformanceBoxes(
                suite_run_id=suite_run.id,
                suite_run_name=suite_run_name,
                values=values,
            )
        )

    response = TrendingPerformance(
        suite_id=suite_id,
        suite_name=get_suite.name,
        environment_id=environment_id,
        environment_name=get_environment.name,
        boxes=performance_boxes,
        timestamps=[suite_run.created_at for suite_run in get_suite_runs],
        suite_run_ids=suite_run_ids,
        suite_run_names=suite_run_names,
        completion_times=completion_times,
    )

    # cache the result
    store_result_in_cache(f"{suite_id}#{environment_id}", AnalyticsCacheTypeEnum.PERFORMANCE, response)

    return response


@with_db_session
def get_usage_data_cached(suite_id: str, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TrendingUsage]:
    # get the suite and environment from request
    get_suite = db_session.get(Suite, suite_id)
    get_environment = db_session.get(Environment, environment_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not get_environment:
        return NotFoundResponse(Environment)

    # check if the actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # primary key is suite_id#environment_id
    primary_key = f"{suite_id}#{environment_id}"

    # get the cached usage data
    cache_result = fetch_result_from_cache(primary_key, AnalyticsCacheTypeEnum.USAGE)

    if cache_result:
        return TrendingUsage.model_validate(cache_result)
    else:
        return NotFoundResponse(TrendingUsage)


@with_db_session
def get_usage_data(suite_id: str, environment_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, TrendingUsage]:
    # get the suite and environment from request
    get_suite = db_session.get(Suite, suite_id)
    get_environment = db_session.get(Environment, environment_id)

    if not get_suite:
        return NotFoundResponse(Suite)

    if not get_environment:
        return NotFoundResponse(Environment)

    # check if the actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get all test runs for this environment in the past 30 days
    past_30_days_test_runs = db_session.exec(
        select(TestRun).where(
            and_(
                TestRun.environment_id == environment_id,
                TestRun.created_at >= (datetime.now(timezone.utc) - timedelta(days=30)),
            )
        )
    ).all()

    # exclude test runs outside of this suite
    past_30_days_test_runs = [test_run for test_run in past_30_days_test_runs if test_run.test.suite_id == suite_id]

    response = TrendingUsage(
        suite_id=suite_id,
        suite_name=get_suite.name,
        environment_id=environment_id,
        environment_name=get_environment.name,
        test_runs=[test_run.created_at.strftime("%Y-%m-%d %H:%M:%S") for test_run in past_30_days_test_runs],
    )

    # primary key is suite_id#environment_id
    primary_key = f"{suite_id}#{environment_id}"

    # cache the result
    store_result_in_cache(primary_key, AnalyticsCacheTypeEnum.USAGE, response)

    return response


@with_db_session
def get_report_data_cached(suite_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, ReportResponse]:
    # get the suite run from request
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    get_suite: Suite = get_suite_run.suite

    # check if the actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    cache_result = fetch_result_from_cache(suite_run_id, AnalyticsCacheTypeEnum.REPORT)

    if cache_result:
        return ReportResponse.model_validate(cache_result)
    else:
        return NotFoundResponse(ReportResponse)


@with_db_session
def get_report_data(suite_run_id: str, actor: dict, db_session: Session) -> Union[NotFoundResponse, InvalidPermissionsResponse, ReportResponse]:
    # get the suite run from request
    get_suite_run = db_session.get(SuiteRun, suite_run_id)

    if not get_suite_run:
        return NotFoundResponse(SuiteRun)

    get_suite: Suite = get_suite_run.suite

    # check if actor has viewer permissions
    if not has_viewer_permissions(actor, get_suite.bot):
        return InvalidPermissionsResponse()

    # get the comparison run
    reporting_comparison_configuration = get_suite.reporting_comparison_configuration

    # most recent same environment
    if reporting_comparison_configuration == ReportingConfigurationEnum.MRSE:
        get_comparison_run = db_session.exec(
            select(SuiteRun)
            .where(
                and_(
                    SuiteRun.suite_id == get_suite.id,
                    SuiteRun.environment_id == get_suite_run.environment_id,
                    SuiteRun.id != get_suite_run.id,
                    not_(
                        SuiteRun.status.in_(
                            (
                                RunStatusEnum.RUNNING,
                                RunStatusEnum.STOPPED,
                                RunStatusEnum.SKIPPED,
                                RunStatusEnum.EVALUATING,
                            )
                        )
                    ),
                    # check TestRuns have valid statuses
                    not_(
                        exists(
                            select(1).where(
                                and_(
                                    TestRun.suite_run_id == SuiteRun.id,
                                    TestRun.status.in_(
                                        (
                                            RunStatusEnum.RUNNING,
                                            RunStatusEnum.STOPPED,
                                            RunStatusEnum.SKIPPED,
                                            RunStatusEnum.EVALUATING,
                                        )
                                    ),
                                )
                            )
                        )
                    ),
                )
            )
            .order_by(SuiteRun.created_at.desc())
        ).first()

    # most recent different environment
    elif reporting_comparison_configuration == ReportingConfigurationEnum.MRDE:
        get_comparison_run = db_session.exec(
            select(SuiteRun)
            .where(
                and_(
                    SuiteRun.suite_id == get_suite.id,
                    SuiteRun.environment_id == get_suite.reporting_comparison_environment_id,
                    not_(
                        SuiteRun.status.in_(
                            (
                                RunStatusEnum.RUNNING,
                                RunStatusEnum.STOPPED,
                                RunStatusEnum.SKIPPED,
                                RunStatusEnum.EVALUATING,
                            )
                        )
                    ),
                    # check TestRuns have valid statuses
                    not_(
                        exists(
                            select(1).where(
                                and_(
                                    TestRun.suite_run_id == SuiteRun.id,
                                    TestRun.status.in_(
                                        (
                                            RunStatusEnum.RUNNING,
                                            RunStatusEnum.STOPPED,
                                            RunStatusEnum.SKIPPED,
                                            RunStatusEnum.EVALUATING,
                                        )
                                    ),
                                )
                            )
                        )
                    ),
                )
            )
            .order_by(SuiteRun.created_at.desc())
        ).first()

    # specific suite run
    elif reporting_comparison_configuration == ReportingConfigurationEnum.SSR:
        get_comparison_run = db_session.get(SuiteRun, get_suite.reporting_comparison_suite_run_id)

    else:
        raise Exception("reporting_comparison_configuration not implemented")

    # If comparison run is not found, return 404
    if not get_comparison_run:
        return NotFoundResponse(SuiteRun)

    # store list of run statuses
    status_enum_values = [status.value for status in RunStatusEnum]

    """ ----------------- COMPARISON SECTION -----------------"""

    # store the status counts for comparison run
    comparison_test_status_counts = [0 for _ in status_enum_values]
    comparison_evaluation_status_counts = [0 for _ in status_enum_values]

    # store the comparison test_id to test_run
    comparison_test_id_to_test_run = {}

    # store the response times
    comparison_evaluation_response_times = []

    # store the unique languages and counts
    comparison_language_data = {}

    # iterate through all test_runs in the comparison run
    for test_run in get_comparison_run.test_runs:
        # store comparison test id to test run lookup
        comparison_test_id_to_test_run[test_run.test_id] = test_run

        # increment the status count for corresponding status
        comparison_test_status_counts[status_enum_values.index(test_run.status)] += 1

        for variant_run in test_run.variant_runs:
            # get the language of the variant
            language = variant_run.variant.language
            language_count = 0
            language_passes = 0

            for evaluation in variant_run.evaluations:
                # skip error evaluations
                if evaluation.status == RunStatusEnum.ERROR:
                    continue

                # increment language count
                language_count += 1
                if evaluation.status == RunStatusEnum.PASS:
                    language_passes += 1

                # append runtimes for evaluation
                if evaluation.replayed_elapsed_seconds_separated:
                    comparison_evaluation_response_times.extend(evaluation.replayed_elapsed_seconds_separated)
                else:
                    comparison_evaluation_response_times.append(evaluation.replayed_elapsed_seconds)

                # increment the status count for corresponding status
                comparison_evaluation_status_counts[status_enum_values.index(evaluation.status)] += 1

            # update the comparison language data
            if language not in comparison_language_data:
                comparison_language_data[language] = {
                    "count": language_count,
                    "passes": language_passes,
                }
            else:
                comparison_language_data[language]["count"] += language_count
                comparison_language_data[language]["passes"] += language_passes

    """ ----------------- MAIN SUITE RUN SECTION -----------------"""

    # track total values
    total_test_count = 0
    total_variant_count = 0
    total_evaluation_count = 0

    # store the test data for first section
    tests_list = []

    # store the test improvements
    test_improvements = []
    test_regressions = []

    # store the test failures
    test_failures = []

    # test and evaluation statuses and their counts
    test_status_counts = [0 for _ in status_enum_values]
    evaluation_status_counts = [0 for _ in status_enum_values]

    # store the response times for evals
    evaluation_response_times = []

    # store the tests with worse performance
    test_worst_performance = []

    # store the languages and counts
    language_data = {}

    # store the errored evaluations
    evaluation_errors = []

    # store the 5 slowest evaluations
    slowest_evaluations = []

    # store the performance threshold percent and seconds
    threshold_percent = (
        get_suite.reporting_performance_threshold_percent or DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_PERCENT
    )

    threshold_seconds = (
        get_suite.reporting_performance_threshold_seconds or DEFAULT_REPORTING_PERFORMANCE_THRESHOLD_SECONDS
    )

    # iterate through all test runs in suite run
    for test_run in get_suite_run.test_runs:
        test: Test = test_run.test
        comparison_test_run: TestRun = comparison_test_id_to_test_run.get(test.id)

        baseline_count = len(test.baselines)
        variant_count = len(test.variants)
        evaluation_count = test.iteration_count * variant_count

        # increment total values
        total_test_count += 1
        total_variant_count += variant_count
        total_evaluation_count += evaluation_count

        # append test
        tests_list.append(
            ReportTestData(
                test_id=test.id,
                test_name=test.name,
                use_default_success_criteria=test.use_default_success_criteria,
                baseline_count=baseline_count,
                variant_count=variant_count,
                iteration_count=test.iteration_count,
                evaluation_count=evaluation_count,
            )
        )

        # check if test has improved pass rate
        if comparison_test_run and test_run.pass_rate and test_run.pass_rate > comparison_test_run.pass_rate:
            test_improvements.append(
                ReportImprovementTest(
                    test_id=test.id,
                    test_run_id=test_run.id,
                    test_name=test.name,
                    pass_rate=test_run.pass_rate,
                    comparison_test_run_id=comparison_test_run.id,
                    comparison_pass_rate=comparison_test_run.pass_rate,
                )
            )
        # check if worse pass rate
        elif comparison_test_run and test_run.pass_rate and test_run.pass_rate < comparison_test_run.pass_rate:
            test_regressions.append(
                ReportRegressionTest(
                    test_id=test.id,
                    test_run_id=test_run.id,
                    test_name=test.name,
                    pass_rate=test_run.pass_rate,
                    comparison_test_run_id=comparison_test_run.id,
                    comparison_pass_rate=comparison_test_run.pass_rate,
                )
            )

        # increment the status count for corresponding status
        test_status_counts[status_enum_values.index(test_run.status)] += 1

        # if the status is fail or mixed, append to failure details
        if test_run.status in [RunStatusEnum.FAIL, RunStatusEnum.MIXED]:
            test_failures.append(
                ReportFailureTest(
                    test_id=test.id,
                    test_name=test.name,
                    pass_rate=test_run.pass_rate,
                    failure_summary=test_run.status_info,
                    test_run_id=test_run.id,
                )
            )

        # check if runtime for test should be flagged (based on suite settings)
        if (
            comparison_test_run
            and test_run.average_replayed_elapsed_seconds
            and test_run.average_replayed_elapsed_seconds
            > comparison_test_run.average_replayed_elapsed_seconds * (threshold_percent + 1)
            and test_run.average_replayed_elapsed_seconds > threshold_seconds
        ):
            # store all runtimes for this test
            runtimes = []
            for variant_run in test_run.variant_runs:
                for evaluation in variant_run.evaluations:
                    # skip error evaluations
                    if evaluation.status == RunStatusEnum.ERROR:
                        # first add to the evaluation errors
                        evaluation_errors.append(
                            ReportEvaluationError(
                                evaluation_id=evaluation.id,
                                evaluation_status=evaluation.status,
                                evaluation_status_info=evaluation.status_info,
                                variant_run_id=variant_run.id,
                                test_run_id=test_run.id,
                                test_id=test.id,
                                test_name=test.name,
                                variant_language=variant_run.variant.language,
                                timestamp=evaluation.created_at,
                            )
                        )
                        continue

                    # skip the stopped evaluations
                    if evaluation.status == RunStatusEnum.STOPPED:
                        continue

                    if evaluation.replayed_elapsed_seconds_separated:
                        runtimes.extend(evaluation.replayed_elapsed_seconds_separated)
                    else:
                        runtimes.append(evaluation.replayed_elapsed_seconds)

            percent_slower = (
                (test_run.average_replayed_elapsed_seconds / comparison_test_run.average_replayed_elapsed_seconds - 1)
                if comparison_test_run.average_replayed_elapsed_seconds != 0
                else 0
            )

            test_worst_performance.append(
                ReportPerformanceTest(
                    test_id=test.id,
                    test_run_id=test_run.id,
                    test_name=test.name,
                    average_run_time=test_run.average_replayed_elapsed_seconds,
                    comparison_average_run_time=comparison_test_run.average_replayed_elapsed_seconds,
                    percent_slower=percent_slower,
                    min_run_time=min(runtimes) if len(runtimes) > 0 else 0,
                    max_run_time=max(runtimes) if len(runtimes) > 0 else 0,
                )
            )

        # iterate through all variant runs
        for variant_run in test_run.variant_runs:
            # get the language of the variant
            language = variant_run.variant.language
            language_count = 0
            language_passes = 0

            # iterate through all evaluations
            for evaluation in variant_run.evaluations:
                # update the language data
                language_count += 1
                if evaluation.status == RunStatusEnum.PASS:
                    language_passes += 1

                # append runtime for evaluation
                if evaluation.replayed_elapsed_seconds > 0:
                    if evaluation.replayed_elapsed_seconds_separated:
                        evaluation_response_times.extend(evaluation.replayed_elapsed_seconds_separated)
                    else:
                        evaluation_response_times.append(evaluation.replayed_elapsed_seconds)

                    # add to the slowest evaluations
                    if len(slowest_evaluations) < 5:
                        slowest_evaluations.append(evaluation)
                    else:
                        slowest_evaluations.append(evaluation)
                        slowest_evaluations.sort(key=lambda x: x.replayed_elapsed_seconds, reverse=True)
                        slowest_evaluations = slowest_evaluations[:5]

                # increment the status count for corresponding status
                evaluation_status_counts[status_enum_values.index(evaluation.status)] += 1

            # update the comparison language data
            if language not in language_data:
                language_data[language] = {
                    "count": language_count,
                    "passes": language_passes,
                }
            else:
                language_data[language]["count"] += language_count
                language_data[language]["passes"] += language_passes

    # calculate pass rates for overview section
    test_pass_rate = test_status_counts[status_enum_values.index(RunStatusEnum.PASS)] / sum(test_status_counts)
    comparison_test_pass_rate = comparison_test_status_counts[status_enum_values.index(RunStatusEnum.PASS)] / sum(
        comparison_test_status_counts
    )

    # calculate the pass rate and counts for the languages
    languages = list(set(language_data.keys()) | set(comparison_language_data.keys()))
    language_counts = []
    comparison_language_counts = []
    language_pass_rates = []
    comparison_language_pass_rates = []

    for language in languages:
        main_count = language_data.get(language, {}).get("count", 0)
        comparison_count = comparison_language_data.get(language, {}).get("count", 0)
        if main_count > 0:
            language_pass_rates.append(language_data.get(language, {}).get("passes", 0) / main_count)
        else:
            language_pass_rates.append(0)
        if comparison_count > 0:
            comparison_language_pass_rates.append(
                comparison_language_data.get(language, {}).get("passes", 0) / comparison_count
            )
        else:
            comparison_language_pass_rates.append(0)

    # get the overview section
    overview_section = ReportOverviewSection(
        total_test_count=total_test_count,
        total_variant_count=total_variant_count,
        total_evaluation_count=total_evaluation_count,
        test_pass_rate=test_pass_rate,
        comparison_test_pass_rate=comparison_test_pass_rate,
        delta_test_pass_rate=test_pass_rate - comparison_test_pass_rate,
        evaluation_pass_rate=get_suite_run.pass_rate,
        comparison_evaluation_pass_rate=get_comparison_run.pass_rate or 0,
        delta_evaluation_pass_rate=get_suite_run.pass_rate - (get_comparison_run.pass_rate or 0),
        run_statuses=status_enum_values,
        test_status_counts=test_status_counts,
        comparison_test_status_counts=comparison_test_status_counts,
        evaluation_status_counts=evaluation_status_counts,
        comparison_evaluation_status_counts=comparison_evaluation_status_counts,
        languages=languages,
        language_counts=language_counts,
        comparison_language_counts=comparison_language_counts,
        language_pass_rates=language_pass_rates,
        comparison_language_pass_rates=comparison_language_pass_rates,
    )

    # get the performance section
    avg_response_time = sum(evaluation_response_times) / (len(evaluation_response_times) or 1)
    comparison_avg_response_time = sum(comparison_evaluation_response_times) / (
        len(comparison_evaluation_response_times) or 1
    )

    performance_data = calculate_performance_buckets(evaluation_response_times, comparison_evaluation_response_times)

    # get the 5 slowest evaluations
    slowest_data = []
    for evaluation in slowest_evaluations:
        variant_run: VariantRun = evaluation.variant_run
        test_run: TestRun = variant_run.test_run
        test: Test = test_run.test

        # get iteration number
        i_num = 1
        for e in variant_run.evaluations:
            if e.id == evaluation.id:
                break
            i_num += 1

        rpe = ReportPerformanceEvaluation(
            evaluation_id=evaluation.id,
            variant_run_id=evaluation.variant_run.id,
            test_run_id=evaluation.variant_run.test_run.id,
            replayed_elapsed_seconds=evaluation.replayed_elapsed_seconds,
            timestamp=evaluation.created_at,
            test_name=test.name,
            variant_language=variant_run.variant.language,
            iteration_number=i_num,
        )

        slowest_data.append(rpe)

    # divide times by 1000 to convert to seconds (round to 2 decimal places)
    performance_section = ReportPerformanceSection(
        average_run_time=avg_response_time,
        comparison_average_run_time=comparison_avg_response_time,
        improvement_rate=(avg_response_time - comparison_avg_response_time) / comparison_avg_response_time * -1,
        buckets=performance_data["buckets"],
        values=performance_data["values"],
        comparison_values=performance_data["comparison_values"],
        test_performances=test_worst_performance,
        slowest_evaluations=slowest_data,
        threshold_percent=threshold_percent,
        threshold_seconds=threshold_seconds,
    )

    # return final result
    response = ReportResponse(
        suite_run_id=suite_run_id,
        suite_run_timestamp=get_suite_run.created_at,
        suite_run_completed_at=get_suite_run.completed_at,
        suite_run_name=get_suite_run.name or f"{get_suite_run.suite.name} - {get_suite_run.environment.name}",
        suite_run_description=get_suite_run.description,
        suite_run_status=get_suite_run.status,
        suite_run_status_info=get_suite_run.status_info,
        suite_run_pass_rate=get_suite_run.pass_rate,
        suite_run_concurrency_limit=get_suite_run.concurrency_limit,
        suite_run_failure_categories=get_suite_run.failure_categories,
        comparison_run_id=get_comparison_run.id,
        comparison_run_timestamp=get_comparison_run.created_at,
        comparison_run_completed_at=get_comparison_run.completed_at,
        comparison_run_name=(
            get_comparison_run.name or f"{get_comparison_run.suite.name} - {get_comparison_run.environment.name}"
        ),
        comparison_run_description=get_comparison_run.description,
        comparison_run_status=get_comparison_run.status,
        comparison_run_status_info=get_comparison_run.status_info,
        comparison_run_pass_rate=get_comparison_run.pass_rate,
        comparison_run_concurrency_limit=get_comparison_run.concurrency_limit,
        tests=tests_list,
        overview=overview_section,
        improvements=ReportImprovementSection(test_improvements=test_improvements, test_regressions=test_regressions),
        failures=ReportFailureSection(test_failures=test_failures),
        evaluation_errors=evaluation_errors,
        performance=performance_section,
        bot=get_suite.bot,
        suite=get_suite,
        environment=get_suite_run.environment,
    )

    # the cache key should be the suite run id and the comparison run id
    primary_key = f"{suite_run_id}#{get_comparison_run.id}"

    # cache the result
    store_result_in_cache(primary_key, AnalyticsCacheTypeEnum.REPORT, response)
    return response


def get_usage_time_saved_cached(actor: dict) -> Union[NotFoundResponse, UsageTimeSaved]:
    # primary key is the user_id or the org_id
    pk = actor.get("org_id") or actor.get("id")

    # get the cached usage data
    cache_result = fetch_result_from_cache(pk, AnalyticsCacheTypeEnum.TIME_SAVED)

    if cache_result:
        return UsageTimeSaved.model_validate(cache_result)
    else:
        return NotFoundResponse(UsageTimeSaved)


@with_db_session
def get_usage_time_saved(actor: dict, db_session: Session) -> UsageTimeSaved:
    logger.info("Start get usage time saved data")

    # Single-tenant mode: no user/org filtering needed
    # Use a condition that's always true to maintain query structure
    actor_condition = True

    def _get_days_of_month(day: datetime) -> List[datetime]:
        all_days = []
        current_day = day.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        while current_day.month == day.month:
            all_days.append(current_day)
            current_day = current_day + timedelta(days=1)
        return all_days

    def _generate_sub_from_categories(categories: List[datetime]) -> UsageTimeSavedSub:
        entries: List[UsageTimeSavedEntry] = []

        # the start time is the first of the categories
        start_time = categories[0]

        for i, date in enumerate(categories):
            # if the date is in the future, add forecasted to the list
            if date >= datetime.now(timezone.utc):
                entries.append(
                    UsageTimeSavedEntry(
                        timestamp=date,
                        time_saved=0,
                        suite_run_count=0,
                        evaluation_count=0,
                        is_forecasted=True,
                    )
                )
                continue

            # if we aren't the last element in the categories, set the end time to the start of the next category
            if i != len(categories) - 1:
                end_time = categories[i + 1]
            else:
                # otherwise, set the end time to +1 day
                end_time = date + timedelta(days=1)

            # get the time saved for the current category
            evaluation_count, suite_run_count, time_saved = _calculate_time_saved(start_time, end_time)

            # add the entry to the list
            entries.append(
                UsageTimeSavedEntry(
                    timestamp=date,
                    time_saved=time_saved,
                    suite_run_count=suite_run_count,
                    evaluation_count=evaluation_count,
                    is_forecasted=False,
                )
            )

        # go through all entries and calculate the forecasted data as a linear estimation
        first_data_point = entries[0].time_saved
        last_data_point = entries[0].time_saved
        num_data_points = 1

        for i, entry in enumerate(entries):
            if not entry.is_forecasted:
                last_data_point = entry.time_saved
                num_data_points += 1
                continue

            # if we are here, then we can calculate the delta and set the forecasted data
            delta = (last_data_point - first_data_point) // num_data_points
            entry.time_saved = entries[i - 1].time_saved + delta

        return UsageTimeSavedSub(entries=entries)

    def _calculate_time_saved(start_time: datetime, end_time: datetime) -> tuple[int, int, int]:
        """
        Returns the EvaluationRecord count, SuiteRun count, and Time Saved
        """
        # get the number of evaluation records between the start and end time
        evaluation_record_count = db_session.exec(
            select(func.count())
            .select_from(EvaluationRecord)
            .where(
                actor_condition,
                EvaluationRecord.created_at >= start_time,
                EvaluationRecord.created_at <= end_time,
            )
        ).one()

        # get the number of suite runs between the start and end time
        # based on counting unique EvaluationRecord.suite_run_id
        suite_run_count = db_session.exec(
            select(func.count(distinct(EvaluationRecord.suite_run_id)))
            .select_from(EvaluationRecord)
            .where(
                actor_condition,
                EvaluationRecord.created_at >= start_time,
                EvaluationRecord.created_at <= end_time,
            )
        ).one()

        # return the time saved
        # 10 minutes per suite run + 2 minutes per evaluation
        time_saved = (suite_run_count * 10) + (evaluation_record_count * 2)

        return evaluation_record_count, suite_run_count, time_saved

    # generate list of dates for current month
    today = datetime.now(timezone.utc)
    current_month_categories = _get_days_of_month(today)

    # generate list of dates for last month
    last_month_day = today - relativedelta(months=1)
    last_month_categories = _get_days_of_month(last_month_day)

    # generate list of dates for all time
    # Add limit(1) to ensure we only fetch one record and optimize the query
    oldest_record = db_session.exec(
        select(EvaluationRecord).where(actor_condition).order_by(EvaluationRecord.created_at.asc()).limit(1)
    ).first()

    if oldest_record:
        # create 30 dates evenly spaced between start and end date
        start_date = oldest_record.created_at.replace(tzinfo=timezone.utc)
        interval = (today - start_date) / 30
        all_time_categories = [start_date + interval * i for i in range(31)]
    else:
        all_time_categories = [datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)]

    # calculate the time saved with the categories
    current_month_time_saved = _generate_sub_from_categories(current_month_categories)
    last_month_time_saved = _generate_sub_from_categories(last_month_categories)
    all_time_time_saved = _generate_sub_from_categories(all_time_categories)

    # make sure all entries before today are not forecasted
    for entry in current_month_time_saved.entries:
        if entry.timestamp < today:
            entry.is_forecasted = False
    # make sure all time is not at all forecasted
    for entry in all_time_time_saved.entries:
        entry.is_forecasted = False
    # make sure last month is not forecasted
    for entry in last_month_time_saved.entries:
        entry.is_forecasted = False

    # if less than 6 non forecasted datapoints for current month, recalculate the forecasted data based
    num_real = 0
    for entry in current_month_time_saved.entries:
        if not entry.is_forecasted:
            num_real += 1

    if num_real <= 5:
        # get the last month's linear estimation
        last_month_time_saved_per_day = last_month_time_saved.entries[-1].time_saved / len(last_month_categories)
        multiplier = 1
        initial = current_month_time_saved.entries[0].time_saved

        # update the forecasted data
        for entry in current_month_time_saved.entries:
            if entry.is_forecasted:
                entry.time_saved = round(initial + (last_month_time_saved_per_day * multiplier))
                multiplier += 1
            else:
                initial = entry.time_saved

    # get the index of the last non forecasted entry in this month
    curr_i = 0
    for entry in current_month_time_saved.entries:
        if not entry.is_forecasted:
            curr_i += 1
        else:
            break

    # ensure we don't overflow
    curr_i = min(curr_i, len(current_month_time_saved.entries) - 1)

    # the delta for current month is the amount added since the last month same index
    comparison_i = min(curr_i, len(last_month_time_saved.entries) - 1)
    # last month time is total summed - comparison i amount
    last_month_time = (
        last_month_time_saved.entries[-1].time_saved - last_month_time_saved.entries[comparison_i].time_saved
    )

    # add to current amount saved to get last month delta
    delta_saved = current_month_time_saved.entries[curr_i].time_saved + last_month_time
    current_month_time_saved.delta = delta_saved
    all_time_time_saved.delta = delta_saved

    response = UsageTimeSaved(
        current_month=current_month_time_saved, last_month=last_month_time_saved, all_time=all_time_time_saved
    )

    # primary key is org_id or user_id
    primary_key = actor.get("org_id") or actor.get("id")

    # cache the result
    store_result_in_cache(primary_key, AnalyticsCacheTypeEnum.TIME_SAVED, response)

    return response


def get_usage_evaluations_flagged_cached(actor: dict) -> Union[NotFoundResponse, UsageEvaluationsFlagged]:
    # primary key is the user_id or the org_id
    pk = actor.get("org_id") or actor.get("id")

    # get the cached usage data
    cache_result = fetch_result_from_cache(pk, AnalyticsCacheTypeEnum.EVALUATIONS_PERFORMED)

    if cache_result:
        return UsageEvaluationsFlagged.model_validate(cache_result)
    else:
        return NotFoundResponse(UsageEvaluationsFlagged)


@with_db_session
def get_usage_evaluations_flagged(actor: dict, db_session: Session) -> UsageEvaluationsFlagged:
    right_now = datetime.now(timezone.utc)
    thirty_days_ago = right_now - timedelta(days=30)

    # Single-tenant mode: no user/org filtering needed
    # Use a condition that's always true to maintain query structure
    actor_condition = True

    # get the last 30 days as categories
    last_30_days = [right_now - timedelta(days=i) for i in range(30)]
    evaluations_performed = [0] * 30
    evaluations_flagged = [0] * 30

    # for each day, get number of evaluations created and number flagged between that day and 30 days ago
    for i, day in enumerate(last_30_days):
        count_created = db_session.exec(
            select(func.count()).where(
                actor_condition, EvaluationRecord.created_at >= thirty_days_ago, EvaluationRecord.created_at <= day
            )
        ).one()

        count_failed = db_session.exec(
            select(func.count()).where(
                actor_condition,
                EvaluationRecord.created_at >= thirty_days_ago,
                EvaluationRecord.created_at <= day,
                EvaluationRecord.status == RunStatusEnum.FAIL,
            )
        ).one()

        evaluations_performed[i] = count_created
        evaluations_flagged[i] = count_failed

    response = UsageEvaluationsFlagged(
        categories=last_30_days,
        evaluations_performed=evaluations_performed,
        evaluations_flagged=evaluations_flagged,
    )

    # primary key is the user_id or the org_id
    primary_key = actor.get("org_id") or actor.get("id")

    # cache the result
    store_result_in_cache(primary_key, AnalyticsCacheTypeEnum.EVALUATIONS_PERFORMED, response)

    return response


def get_usage_numerical_counts_cached(actor: dict) -> Union[NotFoundResponse, UsageNumericalCounts]:
    # primary key is the user_id or the org_id
    pk = actor.get("org_id") or actor.get("id")

    # get the cached usage data
    cache_result = fetch_result_from_cache(pk, AnalyticsCacheTypeEnum.USAGE_NUMERICAL_COUNTS)

    if cache_result:
        return UsageNumericalCounts.model_validate(cache_result)
    else:
        return NotFoundResponse(UsageNumericalCounts)


@with_db_session
def get_usage_numerical_counts(actor: dict, db_session: Session) -> UsageNumericalCounts:
    # get all bots for the user/org
    last_month = datetime.now(timezone.utc) - relativedelta(months=1)

    # Single-tenant mode: get all bots (no user/org filtering)
    all_bots = db_session.exec(select(Bot)).all()

    last_month_bots = [bot for bot in all_bots if bot.created_at.replace(tzinfo=timezone.utc) < last_month]

    bot_count = len(all_bots)
    delta_bot_count = len(all_bots) - len(last_month_bots)

    # get all suites for the user/org
    all_suites = db_session.exec(select(Suite).where(Suite.bot_id.in_([bot.id for bot in all_bots]))).all()
    last_month_suites = [suite for suite in all_suites if suite.created_at.replace(tzinfo=timezone.utc) < last_month]

    suite_count = len(all_suites)
    delta_suite_count = len(all_suites) - len(last_month_suites)

    # get all tests for the user/org
    all_tests = db_session.exec(select(Test).where(Test.suite_id.in_([suite.id for suite in all_suites]))).all()
    last_month_tests = [test for test in all_tests if test.created_at.replace(tzinfo=timezone.utc) < last_month]

    test_count = len(all_tests)
    delta_test_count = len(all_tests) - len(last_month_tests)

    # get all environments for the user/org
    all_environments = db_session.exec(
        select(Environment).where(Environment.bot_id.in_([bot.id for bot in all_bots]))
    ).all()
    last_month_environments = [
        environment
        for environment in all_environments
        if environment.created_at.replace(tzinfo=timezone.utc) < last_month
    ]

    environment_count = len(all_environments)
    delta_environment_count = len(all_environments) - len(last_month_environments)

    variant_count = 0
    last_month_variant_count = 0

    for test in all_tests:
        # subtract 1 from variant count because the first variant is not generated
        variant_count -= 1
        last_month_variant_count -= 1

        for variant in test.variants:
            variant_count += 1
            if variant.created_at.replace(tzinfo=timezone.utc) < last_month:
                last_month_variant_count += 1

    # get all reports for the user/org (this is just the number of suite runs not running)
    all_reports = db_session.exec(
        select(SuiteRun)
        .where(SuiteRun.suite_id.in_([suite.id for suite in all_suites]))
        .where(SuiteRun.status != RunStatusEnum.RUNNING)
    ).all()
    last_month_reports = [
        report for report in all_reports if report.created_at.replace(tzinfo=timezone.utc) < last_month
    ]

    generated_reports_count = len(all_reports)
    delta_generated_reports_count = len(all_reports) - len(last_month_reports)

    response = UsageNumericalCounts(
        bot_count=bot_count,
        delta_bot_count=delta_bot_count,
        suite_count=suite_count,
        delta_suite_count=delta_suite_count,
        test_count=test_count,
        delta_test_count=delta_test_count,
        environment_count=environment_count,
        delta_environment_count=delta_environment_count,
        generated_reports_count=generated_reports_count,
        delta_generated_reports_count=delta_generated_reports_count,
        generated_variants_count=variant_count,
        delta_generated_variants_count=variant_count - last_month_variant_count,
    )

    # primary key is the user_id or the org_id
    primary_key = actor.get("org_id") or actor.get("id")

    # cache the result
    store_result_in_cache(primary_key, AnalyticsCacheTypeEnum.USAGE_NUMERICAL_COUNTS, response)

    return response


def get_usage_language_cached(actor: dict) -> Union[NotFoundResponse, UsageLanguage]:
    # primary key is the user_id or the org_id
    pk = actor.get("org_id") or actor.get("id")

    # get the cached usage data
    cache_result = fetch_result_from_cache(pk, AnalyticsCacheTypeEnum.USAGE_LANGUAGE)

    if cache_result:
        return UsageLanguage.model_validate(cache_result)
    else:
        return NotFoundResponse(UsageLanguage)


@with_db_session
def get_usage_language(actor: dict, db_session: Session) -> UsageLanguage:
    # Single-tenant mode: no user/org filtering needed
    # Use a condition that's always true to maintain query structure
    actor_condition = True

    thirty_days_ago = datetime.now(timezone.utc) - timedelta(days=30)

    all_languages_and_counts = db_session.exec(
        select(EvaluationRecord.language, func.count(EvaluationRecord.language))
        .where(actor_condition)
        .group_by(EvaluationRecord.language)
    ).all()

    all_languages = [language for language, _ in all_languages_and_counts]
    evaluation_counts = [count for _, count in all_languages_and_counts]

    # how many languages created in past month
    langauges_created_past_month = db_session.exec(
        select(func.count(distinct(EvaluationRecord.language))).where(
            actor_condition, EvaluationRecord.created_at >= thirty_days_ago
        )
    ).one()

    language_evaluations_flagged = db_session.exec(
        select(func.count())
        .select_from(EvaluationRecord)
        .where(actor_condition, EvaluationRecord.flagged_language_evaluation.is_(True))
    ).one()

    # how many languages were flagged in past month
    langauge_evaluations_flagged_past_month = db_session.exec(
        select(func.count())
        .select_from(EvaluationRecord)
        .where(
            actor_condition,
            EvaluationRecord.flagged_language_evaluation.is_(True),
            EvaluationRecord.created_at >= thirty_days_ago,
        )
    ).one()

    response = UsageLanguage(
        languages=all_languages,
        evaluation_counts=evaluation_counts,
        language_count=len(all_languages),
        language_count_delta=langauges_created_past_month,
        language_evaluations_flagged=language_evaluations_flagged,
        language_evaluations_flagged_delta=langauge_evaluations_flagged_past_month,
    )

    # primary key is the user_id or the org_id
    primary_key = actor.get("org_id") or actor.get("id")

    # cache the result
    store_result_in_cache(primary_key, AnalyticsCacheTypeEnum.USAGE_LANGUAGE, response)

    return response


@with_db_session
def get_overview_currently_running(actor: dict, db_session: Session) -> OverviewCurrentlyRunning:
    all_bots: List[Bot] = []
    all_environments: List[Environment] = []
    running_suite_runs: List[SuiteRun] = []

    # Single-tenant mode: get all bots (no user/org filtering)
    all_bots = db_session.exec(select(Bot)).all()

    for bot in all_bots:
        all_environments.extend(bot.environments)

    # Get the currently running suite runs
    for environment in all_environments:
        get_running_suite_runs = db_session.exec(
            select(SuiteRun).where(
                SuiteRun.environment_id == environment.id,
                SuiteRun.status.in_([RunStatusEnum.RUNNING, RunStatusEnum.EVALUATING]),
            )
        ).all()
        running_suite_runs.extend(get_running_suite_runs)

    # compile final items
    final_items: List[OverviewCurrentlyRunningSub] = []
    for suite_run in running_suite_runs:
        suite: Suite = suite_run.suite
        environment: Environment = suite_run.environment
        bot: Bot = suite.bot

        final_items.append(
            OverviewCurrentlyRunningSub(
                suite_run_id=suite_run.id,
                suite_run_name=suite_run.name,
                bot_id=bot.id,
                bot_name=bot.name,
                suite_id=suite.id,
                suite_name=suite.name,
                environment_id=environment.id,
                environment_name=environment.name,
                created_by=suite_run.created_by,
                created_at=suite_run.created_at,
                initiation_type=suite_run.initiation_type,
                execution_environment=suite_run.execution_environment or suite_run.created_by,
                concurrency_limit=suite_run.concurrency_limit,
                completed_evaluations=suite_run.completed_evaluations or 0,
                total_evaluations=suite_run.total_evaluations or 0,
                status=suite_run.status,
                status_info=suite_run.status_info,
            )
        )

    # sort final items alphabetically by bot name, then suite name, then environment name
    final_items.sort(key=lambda x: (x.bot_name, x.suite_name, x.environment_name))

    recently_completed: List[SuiteRun] = []
    # get the 5 most recently completed suite runs across all environments
    for environment in all_environments:
        last_5_completed_runs = db_session.exec(
            select(SuiteRun)
            .where(
                SuiteRun.environment_id == environment.id,
                SuiteRun.status != RunStatusEnum.RUNNING,
                SuiteRun.status != RunStatusEnum.EVALUATING,
                SuiteRun.completed_at.is_not(None),
            )
            .order_by(SuiteRun.completed_at.desc())
            .limit(5)
        ).all()
        recently_completed.extend(last_5_completed_runs)

    # Simple sort by completed_at since we know none are null
    recently_completed.sort(key=lambda x: x.completed_at, reverse=True)
    recently_completed = recently_completed[:5]

    # compile final items
    final_recently_completed = [
        OverviewRecentlyCompletedSub(
            suite_run_id=suite_run.id,
            suite_run_name=suite_run.name,
            bot_id=suite_run.suite.bot_id,
            bot_name=suite_run.suite.bot.name,
            suite_id=suite_run.suite_id,
            suite_name=suite_run.suite.name,
            environment_id=suite_run.environment_id,
            environment_name=suite_run.environment.name,
            created_by=suite_run.created_by,
            created_at=suite_run.created_at,
            initiation_type=suite_run.initiation_type,
            concurrency_limit=suite_run.concurrency_limit,
            execution_environment=suite_run.execution_environment or suite_run.created_by,
            completed_at=suite_run.completed_at,
            completed_evaluations=suite_run.completed_evaluations or 0,
            total_evaluations=suite_run.total_evaluations or 0,
            status=suite_run.status,
            status_info=suite_run.status_info,
            pass_rate=suite_run.pass_rate,
        )
        for suite_run in recently_completed
    ]

    return OverviewCurrentlyRunning(items=final_items, recently_completed=final_recently_completed)


@with_db_session
def get_overview_scheduled_suite_runs(actor: dict, db_session: Session) -> OverviewScheduledSuiteRuns:
    all_bots = []
    all_environments = []
    all_schedules = []

    # Single-tenant mode: get all bots (no user/org filtering)
    all_bots = db_session.exec(select(Bot)).all()

    for bot in all_bots:
        all_environments.extend(bot.environments)

    # get all schedules
    for environment in all_environments:
        all_schedules.extend(environment.suite_run_schedules)

    # compile final items
    final_items = []
    for schedule in all_schedules:
        suite = schedule.suite
        environment = schedule.environment
        bot = suite.bot

        # calculate next invocation time
        schedule_expression = schedule.schedule
        cron_expression = schedule_expression[5:].strip("()")

        # Convert current UTC time to schedule's timezone
        now_utc = datetime.now(timezone.utc)
        schedule_tz = pytz.timezone(schedule.timezone)
        now_local = now_utc.astimezone(schedule_tz)

        # Get next run time in schedule's timezone
        cron = croniter(cron_expression, now_local)
        next_local = cron.get_next(datetime)

        # Since croniter returns a timezone-aware datetime, we can directly convert it to UTC
        next_invocation_time = next_local.astimezone(timezone.utc)

        # if the count_past_runs is None, set to 0
        if schedule.count_past_runs is None:
            schedule.count_past_runs = 0

        final_items.append(
            OverviewScheduledSuiteRunsSub(
                schedule_id=schedule.id,
                cron_schedule=schedule.schedule,
                timezone=schedule.timezone,
                count_past_runs=schedule.count_past_runs,
                last_ran_at=schedule.last_run_at,
                next_run_at=next_invocation_time,
                bot_id=bot.id,
                bot_name=bot.name,
                suite_id=suite.id,
                suite_name=suite.name,
                environment_id=environment.id,
                environment_name=environment.name,
                created_by=schedule.created_by,
                created_at=schedule.created_at,
            )
        )

    # commit for changes to schedule
    db_session.commit()

    return OverviewScheduledSuiteRuns(items=final_items)


@with_db_session
def get_overview_suspend(actor: dict, db_session: Session) -> OverviewSuspend:
    all_bots = []

    # Single-tenant mode: get all bots (no user/org filtering)
    all_bots = db_session.exec(select(Bot)).all()

    # compile final bots
    final_bots = []
    for bot in all_bots:
        final_environments = []
        for environment in bot.environments:
            # if no status, set to active
            if not environment.status:
                environment.status = EnvironmentStatusEnum.ACTIVE

            final_environments.append(
                OverviewSuspendEnvironment(
                    id=environment.id,
                    name=environment.name,
                    url=environment.url,
                    status=environment.status,
                    status_last_changed_at=environment.status_last_changed_at,
                    status_last_changed_by=environment.status_last_changed_by,
                )
            )

        final_bots.append(
            OverviewSuspendBot(
                id=bot.id,
                name=bot.name,
                environments=final_environments,
            )
        )

    # commit for changes to environment status
    db_session.commit()

    return OverviewSuspend(bots=final_bots)


def get_overview_all_cached(actor: dict) -> Union[NotFoundResponse, OverviewAll]:
    # primary key is the user_id or the org_id
    pk = actor.get("org_id") or actor.get("id")

    # get the cached usage data
    cache_result = fetch_result_from_cache(pk, AnalyticsCacheTypeEnum.OVERVIEW_ALL)

    if cache_result:
        return OverviewAll.model_validate(cache_result)
    else:
        return NotFoundResponse(OverviewAll)


@with_db_session
def get_overview_all(actor: dict, db_session: Session) -> OverviewAll:
    all_bots: List[Bot] = []
    all_suites: List[Suite] = []
    all_environments: List[Environment] = []

    # Single-tenant mode: get all bots (no user/org filtering)
    all_bots = db_session.exec(select(Bot)).all()

    # compile final items
    final_bots = []
    for bot in all_bots:
        # keep track of number of variants/iterations/tests and final suites
        final_suites = []
        bot_test_count = 0
        bot_variant_count = 0
        bot_iteration_count = 0
        bot_unique_languages = set([])

        all_suites.extend(bot.suites)
        all_environments.extend(bot.environments)

        for suite in bot.suites:
            # track number of variants/iterations/tests
            suite_test_count = 0
            suite_variant_count = 0
            suite_iteration_count = 0
            # track unique languages
            suite_unique_languages = set([])

            # go through variant language setting to get unique languages
            if suite.default_variant_language_settings:
                for language in suite.default_variant_language_settings:
                    if language.get("language"):
                        suite_unique_languages.add(language.get("language"))

            for test in suite.tests:
                suite_test_count += 1
                suite_variant_count += test.variant_count
                suite_iteration_count += test.iteration_count

                # append potential outlier languages
                if not test.use_default_variant_count:
                    for variant in test.variants:
                        suite_unique_languages.add(variant.language)

            # update bot variables
            bot_unique_languages.update(suite_unique_languages)
            bot_test_count += suite_test_count
            bot_variant_count += suite_variant_count
            bot_iteration_count += suite_iteration_count

            # get the most recent suite run statistics
            get_most_recent_suite_run = db_session.exec(
                select(SuiteRun).where(SuiteRun.suite_id == suite.id).order_by(SuiteRun.created_at.desc())
            ).first()
            srn_id = get_most_recent_suite_run.id if get_most_recent_suite_run else None
            srn_created_at = get_most_recent_suite_run.created_at if get_most_recent_suite_run else None
            srn_created_by = get_most_recent_suite_run.created_by if get_most_recent_suite_run else None
            srn_status = get_most_recent_suite_run.status if get_most_recent_suite_run else None
            srn_status_info = get_most_recent_suite_run.status_info if get_most_recent_suite_run else None
            srn_environment_id = get_most_recent_suite_run.environment_id if get_most_recent_suite_run else None
            srn_environment_name = get_most_recent_suite_run.environment.name if get_most_recent_suite_run else None
            srn_pass_rate = get_most_recent_suite_run.pass_rate if get_most_recent_suite_run else None
            srn_total_evaluations = get_most_recent_suite_run.total_evaluations if get_most_recent_suite_run else None
            srn_completed_evaluations = (
                get_most_recent_suite_run.completed_evaluations if get_most_recent_suite_run else None
            )

            final_suites.append(
                OverviewAllSuite(
                    id=suite.id,
                    name=suite.name,
                    unique_languages=list(suite_unique_languages),
                    test_count=suite_test_count,
                    variant_count=suite_variant_count,
                    iteration_count=suite_iteration_count,
                    last_executed_suite_run_id=srn_id,
                    last_executed_at=srn_created_at,
                    last_executed_by=srn_created_by,
                    last_executed_status=srn_status,
                    last_executed_status_info=srn_status_info,
                    last_executed_pass_rate=srn_pass_rate,
                    last_executed_total_evaluations=srn_total_evaluations,
                    last_executed_completed_evaluations=srn_completed_evaluations,
                    last_executed_environment_id=srn_environment_id,
                    last_executed_environment_name=srn_environment_name,
                )
            )

        final_bots.append(
            OverviewAllBot(
                id=bot.id,
                name=bot.name,
                description=bot.description,
                unique_languages=list(bot_unique_languages),
                suites=final_suites,
                environment_count=len(bot.environments),
                test_count=bot_test_count,
                variant_count=bot_variant_count,
                iteration_count=bot_iteration_count,
            )
        )

    # Create the OverviewAll model before caching
    response = OverviewAll(bots=final_bots, all_bots=all_bots, all_suites=all_suites, all_environments=all_environments)

    # Cache the response model instead of the list
    primary_key = actor.get("org_id") or actor.get("id")
    store_result_in_cache(primary_key, AnalyticsCacheTypeEnum.OVERVIEW_ALL, response)

    return response
