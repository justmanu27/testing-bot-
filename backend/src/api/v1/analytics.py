from fastapi import APIRouter, Depends
from fastapi.responses import Response

from src.core import analytics
from src.models.api_schema import (
    OverviewAll,
    OverviewCurrentlyRunning,
    OverviewScheduledSuiteRuns,
    OverviewSuspend,
    ReportResponse,
    TrendingPerformance,
    TrendingSuccess,
    TrendingUsage,
    UsageEvaluationsFlagged,
    UsageLanguage,
    UsageNumericalCounts,
    UsageTimeSaved,
)
from src.utils import get_actor

router = APIRouter(prefix="/analytics")


@router.get(
    "/trending/success",
    response_model=TrendingSuccess,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_trending_success(suite_id: str, environment_id: str, actor: dict = Depends(get_actor)):
    return analytics.get_success_data(suite_id, environment_id, actor)


@router.get(
    "/trending/success/cached",
    response_model=TrendingSuccess,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_trending_success_cached(suite_id: str, environment_id: str, actor: dict = Depends(get_actor)):
    return analytics.get_success_data_cached(suite_id, environment_id, actor)


@router.get(
    "/trending/performance",
    response_model=TrendingPerformance,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_trending_performance(suite_id: str, environment_id: str, actor: dict = Depends(get_actor)):
    return analytics.get_performance_data(suite_id, environment_id, actor)


@router.get(
    "/trending/performance/cached",
    response_model=TrendingPerformance,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_trending_performance_cached(suite_id: str, environment_id: str, actor: dict = Depends(get_actor)):
    return analytics.get_performance_data_cached(suite_id, environment_id, actor)


@router.get(
    "/trending/usage",
    response_model=TrendingUsage,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_trending_usage(suite_id: str, environment_id: str, actor: dict = Depends(get_actor)):
    return analytics.get_usage_data(suite_id, environment_id, actor)


@router.get(
    "/trending/usage/cached",
    response_model=TrendingUsage,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_trending_usage_cached(suite_id: str, environment_id: str, actor: dict = Depends(get_actor)):
    return analytics.get_usage_data_cached(suite_id, environment_id, actor)


@router.get(
    "/report",
    response_model=ReportResponse,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_report(suite_run_id: str, actor: dict = Depends(get_actor)):
    return analytics.get_report_data(suite_run_id, actor)


@router.get(
    "/report/failure_categories_csv",
    response_class=Response,
    tags=["Analytics"],
)
async def get_report_failure_categories_csv(suite_run_id: str, actor: dict = Depends(get_actor)):
    return analytics.get_report_failure_categories_csv(suite_run_id, actor)


@router.get(
    "/usage/time_saved",
    response_model=UsageTimeSaved,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_usage_time_saved(actor: dict = Depends(get_actor)):
    return analytics.get_usage_time_saved(actor)


@router.get(
    "/usage/time_saved/cached",
    response_model=UsageTimeSaved,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_usage_time_saved_cached(actor: dict = Depends(get_actor)):
    return analytics.get_usage_time_saved_cached(actor)


@router.get(
    "/usage/evaluations_flagged",
    response_model=UsageEvaluationsFlagged,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_usage_evaluations_flagged(actor: dict = Depends(get_actor)):
    return analytics.get_usage_evaluations_flagged(actor)


@router.get(
    "/usage/evaluations_flagged/cached",
    response_model=UsageEvaluationsFlagged,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_usage_evaluations_flagged_cached(actor: dict = Depends(get_actor)):
    return analytics.get_usage_evaluations_flagged_cached(actor)


@router.get(
    "/usage/numerical_counts",
    response_model=UsageNumericalCounts,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_usage_numerical_counts(actor: dict = Depends(get_actor)):
    return analytics.get_usage_numerical_counts(actor)


@router.get(
    "/usage/numerical_counts/cached",
    response_model=UsageNumericalCounts,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_usage_numerical_counts_cached(actor: dict = Depends(get_actor)):
    return analytics.get_usage_numerical_counts_cached(actor)


@router.get(
    "/usage/language",
    response_model=UsageLanguage,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_usage_language(actor: dict = Depends(get_actor)):
    return analytics.get_usage_language(actor)


@router.get(
    "/usage/language/cached",
    response_model=UsageLanguage,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_usage_language_cached(actor: dict = Depends(get_actor)):
    return analytics.get_usage_language_cached(actor)


@router.get(
    "/overview/currently_running",
    response_model=OverviewCurrentlyRunning,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_overview_currently_running(actor: dict = Depends(get_actor)):
    return analytics.get_overview_currently_running(actor)


@router.get(
    "/overview/scheduled_suite_runs",
    response_model=OverviewScheduledSuiteRuns,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_overview_scheduled_suite_runs(actor: dict = Depends(get_actor)):
    return analytics.get_overview_scheduled_suite_runs(actor)


@router.get(
    "/overview/suspend",
    response_model=OverviewSuspend,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_overview_suspend(actor: dict = Depends(get_actor)):
    return analytics.get_overview_suspend(actor)


@router.get(
    "/overview/all",
    response_model=OverviewAll,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_overview_all(actor: dict = Depends(get_actor)):
    return analytics.get_overview_all(actor)


@router.get(
    "/overview/all/cached",
    response_model=OverviewAll,
    response_model_exclude_none=True,
    tags=["Analytics"],
)
async def get_overview_all_cached(actor: dict = Depends(get_actor)):
    return analytics.get_overview_all_cached(actor)
