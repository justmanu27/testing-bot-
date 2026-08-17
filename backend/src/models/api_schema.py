from datetime import datetime
from math import ceil
from typing import List, Literal, Optional

from fastapi import UploadFile
from fastapi.responses import JSONResponse
from sqlmodel import SQLModel

from src.models.base import (
    BaselineBase,
    BotBase,
    EnvironmentBase,
    EvaluationBase,
    EvaluationFrameworkBase,
    FrameworkFeedbackBase,
    SubEvaluationBase,
    SuiteBase,
    SuiteDefaultVariantLanguageSettings,
    SuiteRunBase,
    SuiteRunScheduleBase,
    TestBase,
    TestRunBase,
    TimestampModelBase,
    VariantBase,
    VariantRunBase,
)
from src.models.enums import (
    EnvironmentStatusEnum,
    InitiationTypeEnum,
    InteractionTypeEnum,
    ReEvaluateOptionEnum,
    ReportingConfigurationEnum,
    RunStatusEnum,
    SuitePresetEnum,
    SuiteStatusEnum,
)


class NotFoundResponse(JSONResponse):
    def __init__(self, model: SQLModel):
        super().__init__(content={"message": f"Resource {model.__name__} not found"}, status_code=404)


class InvalidPermissionsResponse(JSONResponse):
    def __init__(self):
        super().__init__(content={"message": "You do not have permission to perform this action."}, status_code=403)


class SuccessResponse(JSONResponse):
    """Standard success response for operations that don't return data."""
    def __init__(self, message: str = "Operation completed successfully"):
        super().__init__(content={"status": "OK", "message": message}, status_code=200)


class ErrorResponse(JSONResponse):
    """Standard error response for validation or business logic errors."""
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(content={"error": message}, status_code=status_code)


class BadRequestResponse(JSONResponse):
    """Response for bad request errors (missing or invalid parameters)."""
    def __init__(self, message: str):
        super().__init__(content={"error": message}, status_code=400)


class PaginationData(SQLModel):
    def __init__(self, items_len: int, limit: int, page: int):
        self.current_page = page
        self.total_items = items_len
        self.total_pages = ceil(items_len / limit)

        if self.current_page < self.total_pages:
            self.next_page = f"?page={self.current_page + 1}&limit={limit}"

        if self.current_page > 1:
            self.previous_page = f"?page={self.current_page - 1}&limit={limit}"

    current_page: int
    total_pages: int
    total_items: int
    next_page: Optional[str] = None
    previous_page: Optional[str] = None


class EligibilityReadResponse(SQLModel):
    eligible: bool
    message: Optional[str] = None


"""---------- BOT ----------"""


class BotCreateRequest(BotBase):
    generate_placeholder_children: Optional[bool] = False
    designation: Optional[str] = None


class BotUpdateRequest(SQLModel):
    name: Optional[str] = None
    description: Optional[str] = None


class BotReadResponse(BotBase, TimestampModelBase):
    id: str
    query_selector: Optional[str] = None


class ListBotReadResponse(SQLModel):
    data: List[BotReadResponse]
    pagination: PaginationData


class BotTransferRequest(SQLModel):
    id: str
    organization_id: str


class OrgBotTransferReadResponse(SQLModel):
    id: str
    name: str
    slug: str
    bots: List[BotReadResponse]


class AllBotTransferReadResponse(SQLModel):
    personal: List[BotReadResponse]
    organization: List[OrgBotTransferReadResponse]


"""---------- ENVIRONMENT ----------"""


class AuthReplayRequest(SQLModel):
    auth_replay_json: dict


class AuthReplayResponse(SQLModel):
    auth_replay_json: dict


class EnvironmentCreateRequest(EnvironmentBase):
    pass


class EnvironmentUpdateRequest(SQLModel):
    name: Optional[str] = None
    url: Optional[str] = None
    phone_number: Optional[str] = None
    auth_url: Optional[str] = None


class EnvironmentReadResponse(EnvironmentBase, TimestampModelBase):
    id: str
    has_auth_replay: Optional[bool] = None
    status: Optional[EnvironmentStatusEnum] = None
    status_last_changed_at: Optional[datetime] = None
    status_last_changed_by: Optional[str] = None


class EnvironmentStatusReadResponse(SQLModel):
    id: str
    status: Optional[EnvironmentStatusEnum]
    status_last_changed_at: Optional[datetime]
    status_last_changed_by: Optional[str]


class ListEnvironmentReadResponse(SQLModel):
    data: List[EnvironmentReadResponse]
    pagination: PaginationData


"""---------- SUITE ----------"""


class SuiteCreateRequest(SuiteBase):
    description: Optional[str] = None
    default_success_criteria: Optional[str] = None
    default_iteration_count: Optional[int] = None
    default_variant_count: Optional[int] = None
    default_variant_language_settings: Optional[List[SuiteDefaultVariantLanguageSettings]] = None
    policy_document: Optional[str] = None


class SuiteUpdateRequest(SQLModel):
    name: Optional[str] = None
    description: Optional[str] = None
    status: Optional[SuiteStatusEnum] = None

    default_success_criteria: Optional[str] = None
    default_iteration_count: Optional[int] = None
    default_variant_count: Optional[int] = None
    default_variant_language_settings: Optional[List[SuiteDefaultVariantLanguageSettings]] = None
    variant_language_settings_custom_instructions: Optional[str] = None
    reporting_comparison_configuration: Optional[ReportingConfigurationEnum] = None
    reporting_comparison_suite_run_id: Optional[str] = None
    reporting_comparison_environment_id: Optional[str] = None
    reporting_performance_threshold_percent: Optional[float] = None
    reporting_performance_threshold_seconds: Optional[float] = None
    policy_document: Optional[str] = None
    default_baselines_enabled: Optional[bool] = None

    idle_timeout_seconds: Optional[int] = None
    total_timeout_seconds: Optional[int] = None


class SuiteReadResponse(SuiteBase, TimestampModelBase):
    id: str
    description: Optional[str] = None
    status: Optional[SuiteStatusEnum] = None
    status_info: Optional[str] = None
    default_success_criteria: str
    default_iteration_count: int
    default_variant_count: int
    default_variant_language_settings: Optional[List[SuiteDefaultVariantLanguageSettings]]
    reporting_comparison_configuration: ReportingConfigurationEnum
    reporting_comparison_suite_run_id: Optional[str] = None
    reporting_comparison_environment_id: Optional[str] = None
    reporting_performance_threshold_percent: Optional[float] = None
    reporting_performance_threshold_seconds: Optional[float] = None
    policy_document: Optional[str] = None
    default_baselines_enabled: Optional[bool] = None

    idle_timeout_seconds: Optional[int] = None
    total_timeout_seconds: Optional[int] = None


class ListSuiteReadResponse(SQLModel):
    data: List[SuiteReadResponse]
    pagination: PaginationData


class AllSuiteReadResponse(SQLModel):
    bot_id: str
    bot_name: str
    suites: List[SuiteReadResponse]


class ListAllSuiteReadResponse(SQLModel):
    data: List[AllSuiteReadResponse]


class SuiteCreatePresetRequest(SQLModel):
    bot_id: str
    name: Optional[str] = None
    preset: Optional[SuitePresetEnum] = None
    policy_document: Optional[str] = None
    test_count: int
    prompts_count: int


class SuiteCsvGenerateRequest(SQLModel):
    file: UploadFile
    bot_id: str
    suite_id: Optional[str] = None
    name: Optional[str] = None
    description: Optional[str] = None


class SuiteImportRequest(SQLModel):
    suite_id: str
    target_bot_id: str
    include_baselines: Optional[bool] = None


"""---------- VARIANT ----------"""


class VariantCreateRequest(SQLModel):
    test_id: str
    replay_json: Optional[dict] = None
    language: Optional[str] = None
    count: Optional[int] = None
    interaction_type: Optional[InteractionTypeEnum] = None
    customization: Optional[str] = None


class VariantUpdateRequest(SQLModel):
    replay_json: Optional[dict] = None


class VariantReadResponse(VariantBase, TimestampModelBase):
    id: str
    prompt_recording_id: Optional[str] = None


class ListVariantReadResponse(SQLModel):
    data: List[VariantReadResponse]
    pagination: PaginationData


"""---------- TEST ----------"""


class TestCreateRequest(TestBase):
    pass


class TestUpdateRequest(SQLModel):
    name: Optional[str] = None
    suite_id: Optional[str] = None
    success_criteria: Optional[str] = None
    use_default_success_criteria: Optional[bool] = None
    iteration_count: Optional[int] = None
    use_default_iteration_count: Optional[bool] = None
    variant_count: Optional[int] = None
    use_default_variant_count: Optional[bool] = None
    full_run_enabled: Optional[bool] = None
    policy_snippet: Optional[str] = None


class RecentTestRuns(TestRunBase, TimestampModelBase):
    id: str
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None
    average_replayed_elapsed_seconds: Optional[float] = None
    completed_at: Optional[datetime] = None


class TestReadResponse(TestBase, TimestampModelBase):
    id: str
    success_criteria: str
    use_default_success_criteria: bool
    iteration_count: int
    use_default_iteration_count: bool
    variant_count: int
    use_default_variant_count: bool
    full_run_enabled: bool
    policy_snippet: Optional[str] = None
    baselines_enabled: Optional[bool] = None

    recent_test_runs: Optional[List[RecentTestRuns]] = None
    variants: Optional[List[VariantReadResponse]] = None


class ListTestReadResponse(SQLModel):
    data: List[TestReadResponse]
    pagination: PaginationData


class TestNameCreateRequest(SQLModel):
    html_blob: Optional[str] = None
    replay_json: Optional[dict] = None
    suite_id: Optional[str] = None


class TestNameReadResponse(SQLModel):
    name: str


"""---------- SUB EVALUATION ----------"""


class SubEvaluationReadResponse(SubEvaluationBase):
    id: str
    status: RunStatusEnum
    status_info: Optional[str] = None
    differences: Optional[List[str]] = None
    problematic_snippets: Optional[List[dict]] = None


"""---------- EVALUATION ----------"""


class EvaluationCreateRequest(EvaluationBase):
    replayed_elapsed_seconds_separated: Optional[List[float]] = None


class EvaluationReadResponse(EvaluationBase, TimestampModelBase):
    id: str
    conversation_json: Optional[dict] = None
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_baseline_id: Optional[str] = None
    completed_at: Optional[datetime] = None
    replayed_elapsed_seconds_separated: Optional[List[float]] = None
    sub_evaluations: Optional[List[SubEvaluationReadResponse]] = None
    screenshots: Optional[List[str]] = None
    interaction_type: Optional[InteractionTypeEnum] = None
    transcript_recording_id: Optional[str] = None


class EvaluationCloudErrorRequest(SQLModel):
    variant_run_id: str
    initiation_type: InitiationTypeEnum
    message: str


class EvaluationRebaselineRequest(SQLModel):
    sub_evaluation_id: str
    replace_method: Literal["replace", "add"]


"""---------- VARIANT RUN ----------"""


class VariantRunCreateRequest(VariantRunBase):
    pass


class VariantRunReadResponse(VariantRunBase, TimestampModelBase):
    id: str
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None
    average_replayed_elapsed_seconds: Optional[float] = None
    completed_at: Optional[datetime] = None

    evaluations: List[EvaluationReadResponse]


"""---------- TEST RUN ----------"""


class TestRunCreateRequest(TestRunBase):
    pass


class TestRunReadResponse(TestRunBase, TimestampModelBase):
    id: str
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None
    average_replayed_elapsed_seconds: Optional[float] = None
    completed_at: Optional[datetime] = None

    variant_runs: List[VariantRunReadResponse]


class ListTestRunReadResponse(SQLModel):
    data: List[TestRunReadResponse]
    pagination: PaginationData


"""---------- SUITE RUN ----------"""


class SuiteRunCreateRequest(SuiteRunBase):
    concurrency_limit: Optional[int] = None


class ShortenedTestRunReadResponse(TimestampModelBase):
    id: str
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None
    average_replayed_elapsed_seconds: Optional[float] = None
    completed_at: Optional[datetime] = None

    environment_id: str
    test_id: str
    initiation_type: InitiationTypeEnum
    suite_run_id: Optional[str] = None
    test_name: Optional[str] = None


class SuiteRunReadResponse(SuiteRunBase, TimestampModelBase):
    id: str
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None
    average_replayed_elapsed_seconds: Optional[float] = None
    completed_at: Optional[datetime] = None
    total_evaluations: Optional[int] = None
    completed_evaluations: Optional[int] = None
    concurrency_limit: Optional[int] = None
    concurrency_count: Optional[int] = None
    failure_categories: Optional[List[dict]] = None

    test_runs: List[ShortenedTestRunReadResponse]


class SuiteRunUpdateRequest(SQLModel):
    name: Optional[str] = None
    description: Optional[str] = None

    completed_at: Optional[datetime] = None


class ListSuiteRunReadResponse(SQLModel):
    data: List[SuiteRunReadResponse]
    pagination: PaginationData


class SuiteRunExecuteRequest(SQLModel):
    suite_id: str
    environment_id: str
    schedule_id: Optional[str] = None
    initiation_type: InitiationTypeEnum
    concurrency_limit: Optional[int] = None


class SuiteRunRebaselineRequest(SQLModel):
    replace_existing: Optional[bool] = True
    failures_only: Optional[bool] = True
    main_language_only: Optional[bool] = True


"""---------- BASELINE ----------"""


class BaselineCreateRequest(SQLModel):
    name: Optional[str] = None
    test_id: str
    html_blob: Optional[str] = None
    replay_json: Optional[dict] = None
    evaluation_id: Optional[str] = None


class BaselineUpdateRequest(SQLModel):
    name: Optional[str] = None
    conversation_json: Optional[dict] = None


class BaselineReadResponse(BaselineBase, TimestampModelBase):
    id: str
    name: str


class ListBaselineReadResponse(SQLModel):
    data: List[BaselineReadResponse]
    pagination: PaginationData


class SuiteAllBaselinesReadResponse(SQLModel):
    test_id: str
    test_name: str
    baselines: List[BaselineReadResponse]


class ListSuiteAllBaselinesReadResponse(SQLModel):
    data: List[SuiteAllBaselinesReadResponse]


"""---------- TRENDING ANALYTICS ----------"""


class TrendingSuccessStatuses(SQLModel):
    name: RunStatusEnum
    data: List[int]


class TrendingSuccess(SQLModel):
    suite_id: str
    suite_name: str
    environment_id: str
    environment_name: str

    suite_run_ids: List[str]
    suite_run_names: List[str]
    timestamps: List[datetime]

    evaluations_performed: List[int]
    test_statuses: List[TrendingSuccessStatuses]
    evaluation_pass_rates: List[float]


class TrendingPerformanceBoxes(SQLModel):
    suite_run_id: str
    suite_run_name: str

    values: List[float]


class TrendingPerformance(SQLModel):
    suite_id: str
    suite_name: str
    environment_id: str
    environment_name: str

    boxes: List[TrendingPerformanceBoxes]
    timestamps: List[datetime]

    suite_run_ids: List[str]
    suite_run_names: List[str]
    completion_times: List[float]


class TrendingUsage(SQLModel):
    suite_id: str
    suite_name: str
    environment_id: str
    environment_name: str

    test_runs: List[datetime]


""" ---------- REPORT ANALYTICS ---------- """


class ReportTestData(SQLModel):
    test_id: str
    test_name: str
    use_default_success_criteria: bool

    baseline_count: int
    variant_count: int
    iteration_count: int
    evaluation_count: int


class ReportOverviewSection(SQLModel):
    total_test_count: int
    total_variant_count: int
    total_evaluation_count: int

    test_pass_rate: float
    comparison_test_pass_rate: float
    delta_test_pass_rate: float

    evaluation_pass_rate: float
    comparison_evaluation_pass_rate: float
    delta_evaluation_pass_rate: float

    run_statuses: List[RunStatusEnum]
    test_status_counts: List[int]
    comparison_test_status_counts: List[int]
    evaluation_status_counts: List[int]
    comparison_evaluation_status_counts: List[int]

    languages: List[str]
    language_counts: List[int]
    comparison_language_counts: List[int]

    language_pass_rates: List[float]
    comparison_language_pass_rates: List[float]


class ReportImprovementTest(SQLModel):
    test_id: str
    test_run_id: str
    test_name: str
    pass_rate: float
    comparison_test_run_id: str
    comparison_pass_rate: float


class ReportRegressionTest(SQLModel):
    test_id: str
    test_run_id: str
    test_name: str
    pass_rate: float
    comparison_test_run_id: str
    comparison_pass_rate: float


class ReportImprovementSection(SQLModel):
    test_improvements: List[ReportImprovementTest]
    test_regressions: List[ReportRegressionTest]


class ReportFailureTest(SQLModel):
    test_id: str
    test_name: str
    pass_rate: float
    failure_summary: Optional[str]
    test_run_id: str


class ReportFailureSection(SQLModel):
    test_failures: List[ReportFailureTest]


class ReportPerformanceTest(SQLModel):
    test_id: str
    test_run_id: str
    test_name: str
    average_run_time: float
    comparison_average_run_time: float
    percent_slower: float

    min_run_time: float
    max_run_time: float


class ReportPerformanceEvaluation(SQLModel):
    evaluation_id: str
    variant_run_id: str
    test_run_id: str
    timestamp: datetime

    test_name: str
    variant_language: str
    iteration_number: int

    replayed_elapsed_seconds: float


class ReportPerformanceSection(SQLModel):
    average_run_time: float
    comparison_average_run_time: float
    improvement_rate: float

    buckets: List[str]
    values: List[int]
    comparison_values: List[int]

    test_performances: List[ReportPerformanceTest]
    slowest_evaluations: List[ReportPerformanceEvaluation]

    threshold_percent: float
    threshold_seconds: float


class ReportEvaluationError(SQLModel):
    evaluation_id: str

    evaluation_status: RunStatusEnum
    evaluation_status_info: Optional[str] = None
    timestamp: datetime
    variant_language: str

    variant_run_id: str
    test_run_id: str

    test_id: str
    test_name: str


class ReportResponse(SQLModel):
    suite_run_id: str
    suite_run_timestamp: datetime
    suite_run_completed_at: Optional[datetime] = None
    suite_run_name: str
    suite_run_description: Optional[str] = None
    suite_run_status: RunStatusEnum
    suite_run_status_info: Optional[str] = None
    suite_run_pass_rate: Optional[float] = None
    suite_run_concurrency_limit: Optional[int] = None
    suite_run_failure_categories: Optional[List[dict]] = None

    comparison_run_id: str
    comparison_run_timestamp: datetime
    comparison_run_completed_at: Optional[datetime] = None
    comparison_run_name: str
    comparison_run_description: Optional[str] = None
    comparison_run_status: RunStatusEnum
    comparison_run_status_info: Optional[str] = None
    comparison_run_pass_rate: Optional[float] = None
    comparison_run_concurrency_limit: Optional[int] = None

    tests: List[ReportTestData]

    overview: ReportOverviewSection
    improvements: ReportImprovementSection
    failures: ReportFailureSection
    performance: ReportPerformanceSection
    evaluation_errors: List[ReportEvaluationError]

    bot: BotReadResponse
    suite: SuiteReadResponse
    environment: EnvironmentReadResponse


""" ---------- SCHEDULE ---------- """


class SuiteRunScheduleCreateRequest(SuiteRunScheduleBase):
    concurrency_limit: Optional[int] = None


class SuiteRunScheduleUpdateRequest(SQLModel):
    schedule: Optional[str] = None
    timezone: Optional[str] = None
    concurrency_limit: Optional[int] = None


class SuiteRunScheduleReadResponse(SuiteRunScheduleBase, TimestampModelBase):
    id: str
    concurrency_limit: Optional[int] = None


class ListSuiteRunScheduleReadResponse(SQLModel):
    data: List[SuiteRunScheduleReadResponse]
    pagination: PaginationData


""" ---------- FRAMEWORK ---------- """


class FrameworkFeedbackCreateRequest(SQLModel):
    evaluation_id: Optional[str] = None
    re_evaluate_option: Optional[ReEvaluateOptionEnum] = None
    user_comment: str


class FrameworkFeedbackReadResponse(FrameworkFeedbackBase, TimestampModelBase):
    id: str


class FrameworkFeedbackUpdateRequest(SQLModel):
    user_comment: Optional[str] = None


class ListFrameworkFeedbackReadResponse(SQLModel):
    data: List[FrameworkFeedbackReadResponse]


class EvaluationFrameworkReadResponse(EvaluationFrameworkBase, TimestampModelBase):
    id: str


class ListEvaluationFrameworkReadResponse(SQLModel):
    data: List[EvaluationFrameworkReadResponse]


""" ---------- OVERVIEW ---------- """


class OverviewRecentlyCompletedSub(SQLModel):
    suite_run_id: str
    suite_run_name: Optional[str] = None

    bot_id: str
    bot_name: str
    suite_id: str
    suite_name: str
    environment_id: str
    environment_name: str

    created_by: str
    created_at: datetime
    initiation_type: InitiationTypeEnum
    concurrency_limit: Optional[int] = None
    execution_environment: str
    completed_at: datetime

    completed_evaluations: int
    total_evaluations: int
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None


class OverviewCurrentlyRunningSub(SQLModel):
    suite_run_id: str
    suite_run_name: Optional[str] = None

    bot_id: str
    bot_name: str
    suite_id: str
    suite_name: str
    environment_id: str
    environment_name: str

    created_by: str
    created_at: datetime
    initiation_type: InitiationTypeEnum
    concurrency_limit: Optional[int] = None
    execution_environment: str

    completed_evaluations: int
    total_evaluations: int
    status: RunStatusEnum
    status_info: Optional[str] = None


class OverviewCurrentlyRunning(SQLModel):
    items: List[OverviewCurrentlyRunningSub]
    recently_completed: List[OverviewRecentlyCompletedSub]


class OverviewScheduledSuiteRunsSub(SQLModel):
    schedule_id: str
    cron_schedule: str
    timezone: str

    count_past_runs: int
    last_ran_at: Optional[datetime] = None
    next_run_at: datetime

    bot_id: str
    bot_name: str
    suite_id: str
    suite_name: str
    environment_id: str
    environment_name: str

    created_by: str
    created_at: datetime


class OverviewScheduledSuiteRuns(SQLModel):
    items: List[OverviewScheduledSuiteRunsSub]


class OverviewSuspendEnvironment(SQLModel):
    id: str
    name: str
    url: Optional[str] = None
    phone_number: Optional[str] = None
    status: EnvironmentStatusEnum
    status_last_changed_at: Optional[datetime] = None
    status_last_changed_by: Optional[str] = None


class OverviewSuspendBot(SQLModel):
    id: str
    name: str
    environments: List[OverviewSuspendEnvironment]


class OverviewSuspend(SQLModel):
    bots: List[OverviewSuspendBot]


class OverviewAllSuite(SQLModel):
    id: str
    name: str

    test_count: int
    variant_count: int
    iteration_count: int

    unique_languages: List[str]

    last_executed_suite_run_id: Optional[str] = None
    last_executed_at: Optional[datetime] = None
    last_executed_by: Optional[str] = None
    last_executed_status: Optional[RunStatusEnum] = None
    last_executed_status_info: Optional[str] = None
    last_executed_pass_rate: Optional[float] = None
    last_executed_total_evaluations: Optional[int] = None
    last_executed_completed_evaluations: Optional[int] = None
    last_executed_environment_id: Optional[str] = None
    last_executed_environment_name: Optional[str] = None


class OverviewAllBot(SQLModel):
    id: str
    name: str
    description: Optional[str] = None
    unique_languages: List[str]

    suites: List[OverviewAllSuite]

    environment_count: int
    test_count: int
    variant_count: int
    iteration_count: int


class OverviewAll(SQLModel):
    bots: List[OverviewAllBot]

    all_bots: List[BotReadResponse]
    all_suites: List[SuiteReadResponse]
    all_environments: List[EnvironmentReadResponse]


""" ---------- USAGE ---------- """


class UsageTimeSavedEntry(SQLModel):
    timestamp: datetime
    time_saved: int
    is_forecasted: bool
    suite_run_count: int
    evaluation_count: int


class UsageTimeSavedSub(SQLModel):
    entries: List[UsageTimeSavedEntry]
    delta: Optional[int] = None


class UsageTimeSaved(SQLModel):
    current_month: UsageTimeSavedSub
    last_month: UsageTimeSavedSub
    all_time: UsageTimeSavedSub


class UsageNumericalCounts(SQLModel):
    bot_count: int
    delta_bot_count: int

    suite_count: int
    delta_suite_count: int

    test_count: int
    delta_test_count: int

    environment_count: int
    delta_environment_count: int

    generated_reports_count: int
    delta_generated_reports_count: int

    generated_variants_count: int
    delta_generated_variants_count: int


class UsageEvaluationsFlagged(SQLModel):
    categories: List[datetime]
    evaluations_performed: List[int]
    evaluations_flagged: List[int]


class UsageLanguage(SQLModel):
    languages: List[str]
    evaluation_counts: List[int]

    language_count: int
    language_count_delta: int

    language_evaluations_flagged: int
    language_evaluations_flagged_delta: int


""" ---------- PHONE ---------- """


class PhoneInitiateTestRunRequest(SQLModel):
    test_id: str
    environment_id: str


class PhoneInitiateSuiteRunRequest(SQLModel):
    suite_id: str
    environment_id: str


class PhoneInitiateResponse(SQLModel):
    pass


class PhoneCreateTestRequest(SQLModel):
    name: str
    suite_id: str
    objective: str
