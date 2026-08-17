from datetime import datetime, timezone
from typing import List, Optional

from pydantic import BaseModel
from sqlmodel import JSON, Column, Field, SQLModel

from src.models.enums import InitiationTypeEnum, InteractionTypeEnum


class LLMAPIResponseError(BaseModel):
    error: str
    raw_request: Optional[str] = None
    raw_response: Optional[str] = None


class TimestampModelBase(SQLModel):
    """
    Base model with timestamp fields.
    Single-tenant mode: created_by and last_updated_by are hardcoded to "system".
    """
    created_by: str = "system"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    last_updated_by: str = "system"
    last_updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class BotBase(SQLModel):
    """
    Bot base model.
    Single-tenant mode: organization_id and user_id have been removed.
    """
    name: str
    description: Optional[str] = None
    interaction_type: Optional[InteractionTypeEnum] = None


class EnvironmentBase(SQLModel):
    name: str
    url: Optional[str] = None
    auth_url: Optional[str] = None
    html_guide: Optional[dict] = Field(default=None, sa_column=Column(JSON, nullable=True))
    interaction_type: Optional[InteractionTypeEnum] = None

    bot_id: str = Field(foreign_key="bot.id")


class SuiteBase(SQLModel):
    name: str
    bot_id: str = Field(foreign_key="bot.id")


class SuiteDefaultVariantLanguageSettings(BaseModel):
    language: str = None
    count: int = None

    class Config:
        from_attributes = True


class SuiteRunBase(SQLModel):
    name: Optional[str] = None
    description: Optional[str] = None
    initiation_type: InitiationTypeEnum

    # This will either be the user_id if ran locally or 'cloud' if in cloud environment
    execution_environment: Optional[str] = None

    suite_id: str = Field(foreign_key="suite.id")
    environment_id: str = Field(foreign_key="environment.id")


class TestBase(SQLModel):
    name: str
    suite_id: str = Field(foreign_key="suite.id")


class TestRunBase(SQLModel):
    environment_id: str = Field(foreign_key="environment.id")
    test_id: str = Field(foreign_key="test.id")
    initiation_type: InitiationTypeEnum
    suite_run_id: Optional[str] = Field(default=None, foreign_key="suite_run.id")


class BaselineBase(SQLModel):
    name: str
    html_blob: Optional[str] = None
    cleaned_html: Optional[str] = None
    language: Optional[str] = None
    test_id: str = Field(foreign_key="test.id")
    conversation_json: Optional[dict] = None


class VariantBase(SQLModel):
    test_id: str = Field(foreign_key="test.id")
    replay_json: dict = Field(sa_column=Column(JSON))
    language: Optional[str] = None
    interaction_type: Optional[InteractionTypeEnum] = None


class VariantRunBase(SQLModel):
    test_run_id: str = Field(foreign_key="test_run.id")
    variant_id: str = Field(foreign_key="variant.id")
    initiation_type: InitiationTypeEnum


class EvaluationBase(SQLModel):
    variant_run_id: str = Field(foreign_key="variant_run.id")
    html_blob: Optional[str] = None
    cleaned_html: Optional[str] = None
    replayed_elapsed_seconds: Optional[float] = None
    initiation_type: InitiationTypeEnum
    interaction_type: Optional[InteractionTypeEnum] = None

    evaluation_framework_id: Optional[str] = Field(default=None, foreign_key="evaluation_framework.id")


class SubEvaluationBase(SQLModel):
    evaluation_id: str = Field(foreign_key="evaluation.id")
    baseline_id: Optional[str] = Field(default=None, foreign_key="baseline.id")


class SuiteRunScheduleBase(SQLModel):
    suite_id: str = Field(foreign_key="suite.id")
    environment_id: str = Field(foreign_key="environment.id")
    schedule: str
    timezone: Optional[str] = None


class EvaluationFrameworkBase(SQLModel):
    active: bool
    content: str

    steps: Optional[List[dict]] = Field(default=None, sa_column=Column(JSON))

    suite_id: str = Field(foreign_key="suite.id")


class FrameworkFeedbackBase(SQLModel):
    suite_id: str = Field(foreign_key="suite.id")
    evaluation_status: Optional[str] = None
    evaluation_status_info: Optional[str] = None
    evaluation_id: Optional[str] = None
    variant_run_id: Optional[str] = None
    test_run_id: Optional[str] = None

    user_comment: str
    framework_snippets: Optional[List[str]] = Field(default=None, sa_column=Column(JSON))
