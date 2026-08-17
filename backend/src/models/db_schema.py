from datetime import datetime
from typing import List, Optional

from sqlmodel import JSON, Column, Field, Relationship, SQLModel

from src.models.base import (
    BaselineBase,
    BotBase,
    EnvironmentBase,
    EvaluationBase,
    EvaluationFrameworkBase,
    FrameworkFeedbackBase,
    SubEvaluationBase,
    SuiteBase,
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
    ReportingConfigurationEnum,
    RunStatusEnum,
    SuiteStatusEnum,
)
from src.utils import generate_id, get_default_success_criteria


class Bot(BotBase, TimestampModelBase, table=True):
    __tablename__ = "bot"
    id: str = Field(primary_key=True, default_factory=generate_id("bot"))

    query_selector: Optional[str] = None

    environments: List["Environment"] = Relationship(back_populates="bot", sa_relationship_kwargs={"cascade": "delete"})
    suites: List["Suite"] = Relationship(back_populates="bot", sa_relationship_kwargs={"cascade": "delete"})


class Environment(EnvironmentBase, TimestampModelBase, table=True):
    __tablename__ = "environment"
    id: str = Field(primary_key=True, default_factory=generate_id("env"))
    auth_replay_data: Optional[str] = None

    status: Optional[EnvironmentStatusEnum] = None
    status_last_changed_at: Optional[datetime] = None
    status_last_changed_by: Optional[str] = None

    bot: Bot = Relationship(back_populates="environments")
    suite_runs: List["SuiteRun"] = Relationship(
        back_populates="environment", sa_relationship_kwargs={"cascade": "delete"}
    )
    test_runs: List["TestRun"] = Relationship(
        back_populates="environment", sa_relationship_kwargs={"cascade": "delete"}
    )
    suite_run_schedules: List["SuiteRunSchedule"] = Relationship(
        back_populates="environment", sa_relationship_kwargs={"cascade": "delete"}
    )


class Suite(SuiteBase, TimestampModelBase, table=True):
    __tablename__ = "suite"
    id: str = Field(primary_key=True, default_factory=generate_id("swt"))
    description: Optional[str] = None

    status: Optional[SuiteStatusEnum] = None
    status_info: Optional[str] = None

    default_success_criteria: str = Field(default=get_default_success_criteria())
    default_iteration_count: int = Field(default=1)
    default_variant_count: int = Field(default=1)
    default_variant_language_settings: Optional[List[dict]] = Field(default=None, sa_column=Column(JSON, nullable=True))
    reporting_comparison_configuration: ReportingConfigurationEnum = Field(default=ReportingConfigurationEnum.MRSE)
    reporting_comparison_suite_run_id: Optional[str] = None
    reporting_comparison_environment_id: Optional[str] = None
    reporting_performance_threshold_percent: Optional[float] = None
    reporting_performance_threshold_seconds: Optional[float] = None
    default_baselines_enabled: Optional[bool] = None
    policy_document: Optional[str] = None

    idle_timeout_seconds: Optional[int] = None
    total_timeout_seconds: Optional[int] = None

    bot: Bot = Relationship(back_populates="suites")
    suite_runs: List["SuiteRun"] = Relationship(back_populates="suite", sa_relationship_kwargs={"cascade": "delete"})
    tests: List["Test"] = Relationship(back_populates="suite", sa_relationship_kwargs={"cascade": "delete"})
    suite_run_schedules: List["SuiteRunSchedule"] = Relationship(
        back_populates="suite", sa_relationship_kwargs={"cascade": "delete"}
    )
    evaluation_frameworks: List["EvaluationFramework"] = Relationship(
        back_populates="suite", sa_relationship_kwargs={"cascade": "delete"}
    )
    framework_feedbacks: List["FrameworkFeedback"] = Relationship(
        back_populates="suite", sa_relationship_kwargs={"cascade": "delete"}
    )


class SuiteRun(SuiteRunBase, TimestampModelBase, table=True):
    __tablename__ = "suite_run"
    id: str = Field(primary_key=True, default_factory=generate_id("srn"))

    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None
    average_replayed_elapsed_seconds: Optional[float] = None
    completed_at: Optional[datetime] = None
    total_evaluations: Optional[int] = None
    completed_evaluations: Optional[int] = None
    concurrency_limit: Optional[int] = None

    failure_categories: Optional[List[dict]] = Field(default=None, sa_column=Column(JSON, nullable=True))

    suite: Suite = Relationship(back_populates="suite_runs")
    environment: Environment = Relationship(back_populates="suite_runs")
    test_runs: List["TestRun"] = Relationship(back_populates="suite_run", sa_relationship_kwargs={"cascade": "delete"})


class Test(TestBase, TimestampModelBase, table=True):
    __tablename__ = "test"
    id: str = Field(primary_key=True, default_factory=generate_id("tst"))

    success_criteria: str
    use_default_success_criteria: bool = True
    iteration_count: int
    use_default_iteration_count: bool = True
    variant_count: int
    use_default_variant_count: bool = True
    full_run_enabled: bool = True

    policy_snippet: Optional[str] = None

    suite: Suite = Relationship(back_populates="tests")
    test_runs: List["TestRun"] = Relationship(back_populates="test", sa_relationship_kwargs={"cascade": "delete"})
    baselines: List["Baseline"] = Relationship(back_populates="test", sa_relationship_kwargs={"cascade": "delete"})
    variants: List["Variant"] = Relationship(back_populates="test", sa_relationship_kwargs={"cascade": "delete"})


class TestRun(TestRunBase, TimestampModelBase, table=True):
    __tablename__ = "test_run"
    id: str = Field(primary_key=True, default_factory=generate_id("trn"))
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None
    average_replayed_elapsed_seconds: Optional[float] = None
    completed_at: Optional[datetime] = None

    test: Test = Relationship(back_populates="test_runs")
    environment: Environment = Relationship(back_populates="test_runs")
    suite_run: Optional[SuiteRun] = Relationship(back_populates="test_runs")
    variant_runs: List["VariantRun"] = Relationship(
        back_populates="test_run", sa_relationship_kwargs={"cascade": "delete"}
    )


class Baseline(BaselineBase, TimestampModelBase, table=True):
    __tablename__ = "baseline"
    id: str = Field(primary_key=True, default_factory=generate_id("bln"))

    conversation_json: Optional[dict] = Field(default=None, sa_column=Column(JSON, nullable=True))

    test: Test = Relationship(back_populates="baselines")
    sub_evaluations: List["SubEvaluation"] = Relationship(
        back_populates="baseline", sa_relationship_kwargs={"cascade": "delete"}
    )


class Variant(VariantBase, TimestampModelBase, table=True):
    __tablename__ = "variant"

    id: str = Field(primary_key=True, default_factory=generate_id("var"))
    prompt_recording_id: Optional[str] = None

    test: Test = Relationship(back_populates="variants")
    variant_runs: List["VariantRun"] = Relationship(
        back_populates="variant", sa_relationship_kwargs={"cascade": "delete"}
    )


class VariantRun(VariantRunBase, TimestampModelBase, table=True):
    __tablename__ = "variant_run"

    id: str = Field(primary_key=True, default_factory=generate_id("vrn"))

    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_rate: Optional[float] = None
    average_replayed_elapsed_seconds: Optional[float] = None
    completed_at: Optional[datetime] = None

    test_run: TestRun = Relationship(back_populates="variant_runs")
    variant: Variant = Relationship(back_populates="variant_runs")
    evaluations: List["Evaluation"] = Relationship(
        back_populates="variant_run", sa_relationship_kwargs={"cascade": "delete"}
    )


class Evaluation(EvaluationBase, TimestampModelBase, table=True):
    __tablename__ = "evaluation"

    id: str = Field(primary_key=True, default_factory=generate_id("evl"))
    conversation_json: Optional[dict] = Field(default=None, sa_column=Column(JSON, nullable=True))

    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_baseline_id: Optional[str] = None
    completed_at: Optional[datetime] = None
    replayed_elapsed_seconds_separated: Optional[List[float]] = Field(
        default=None, sa_column=Column(JSON, nullable=True)
    )
    transcript_recording_id: Optional[str] = None

    variant_run: VariantRun = Relationship(back_populates="evaluations")
    sub_evaluations: List["SubEvaluation"] = Relationship(
        back_populates="evaluation", sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )
    evaluation_framework: Optional["EvaluationFramework"] = Relationship(back_populates="evaluations")


class SubEvaluation(SubEvaluationBase, table=True):
    __tablename__ = "sub_evaluation"

    id: str = Field(primary_key=True, default_factory=generate_id("sev"))

    status: RunStatusEnum
    status_info: Optional[str] = None

    problematic_snippets: Optional[List[dict]] = Field(default=None, sa_column=Column(JSON, nullable=True))

    evaluation: Evaluation = Relationship(back_populates="sub_evaluations")
    baseline: Baseline = Relationship(back_populates="sub_evaluations")


class SuiteRunSchedule(SuiteRunScheduleBase, TimestampModelBase, table=True):
    __tablename__ = "suite_run_schedule"

    id: str = Field(primary_key=True, default_factory=generate_id("sch"))

    last_run_at: Optional[datetime] = None
    count_past_runs: Optional[int] = None
    concurrency_limit: Optional[int] = None

    suite: Suite = Relationship(back_populates="suite_run_schedules")
    environment: Environment = Relationship(back_populates="suite_run_schedules")


class EvaluationFramework(EvaluationFrameworkBase, TimestampModelBase, table=True):
    __tablename__ = "evaluation_framework"

    id: str = Field(primary_key=True, default_factory=generate_id("fwk"))

    suite: Suite = Relationship(back_populates="evaluation_frameworks")
    evaluations: List["Evaluation"] = Relationship(
        back_populates="evaluation_framework", sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )


class FrameworkFeedback(FrameworkFeedbackBase, TimestampModelBase, table=True):
    __tablename__ = "framework_feedback"

    id: str = Field(primary_key=True, default_factory=generate_id("fbk"))

    suite: Suite = Relationship(back_populates="framework_feedbacks")


class EvaluationRecord(SQLModel, table=True):
    """
    Denormalized evaluation record for analytics.
    Single-tenant mode: organization_id and user_id have been removed.
    """
    __tablename__ = "evaluation_record"

    id: str = Field(primary_key=True, default_factory=generate_id("rec"))

    # parent IDs (these are not foreign keys so parents can be deleted)
    evaluation_id: str
    variant_run_id: str
    test_run_id: str
    suite_run_id: Optional[str] = None
    test_id: str
    variant_id: str
    suite_id: str
    environment_id: str
    bot_id: str
    evaluation_framework_id: Optional[str] = None

    # store direct object instead of reference to children
    sub_evaluations: Optional[List[dict]] = Field(default=None, sa_column=Column(JSON))

    # fields that are part of base evaluation object
    initiation_type: InitiationTypeEnum
    html_blob: Optional[str] = None
    conversation_json: Optional[dict] = Field(default=None, sa_column=Column(JSON, nullable=True))
    status: RunStatusEnum
    status_info: Optional[str] = None
    pass_baseline_id: Optional[str] = None
    completed_at: Optional[datetime] = None
    replayed_elapsed_seconds: Optional[float] = None
    replayed_elapsed_seconds_separated: Optional[List[float]] = Field(
        default=None, sa_column=Column(JSON, nullable=True)
    )
    transcript_recording_id: Optional[str] = None
    interaction_type: Optional[InteractionTypeEnum] = None
    created_at: datetime
    created_by: str
    last_updated_at: datetime
    last_updated_by: str

    # additional fields that are useful for analytics
    language: Optional[str] = None
    concurrency_limit: Optional[int] = None
    execution_environment: Optional[str] = None

    # this marks if this evaluation was not in the primary language +
    # this evaluation failed, but the primary langauge evaluation passed
    flagged_language_evaluation: Optional[bool] = None
