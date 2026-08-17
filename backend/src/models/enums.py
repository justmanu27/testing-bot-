from enum import Enum


class RunStatusEnum(str, Enum):
    RUNNING = "Running"
    EVALUATING = "Evaluating"
    PASS = "Pass"
    MIXED = "Mixed"
    FAIL = "Fail"
    STOPPED = "Stopped"
    ERROR = "Error"
    SKIPPED = "Skipped"


class InitiationTypeEnum(str, Enum):
    MANUAL = "Manual"
    AUTOMATED = "Automated"
    SCHEDULED = "Scheduled"


class ReportingConfigurationEnum(str, Enum):
    MRSE = "most_recent_same_environment"
    MRDE = "most_recent_different_environment"
    SSR = "specific_suite_run"


class SuitePresetEnum(str, Enum):
    SECURITY = "security"


class AnalyticsCacheTypeEnum(str, Enum):
    # In the Analytics Tab
    SUCCESS = "success"
    PERFORMANCE = "performance"
    USAGE = "usage"

    # In the Reports Tab
    REPORT = "report"

    # In the Usage Tab
    TIME_SAVED = "time_saved"
    EVALUATIONS_PERFORMED = "evaluations_performed"
    USAGE_NUMERICAL_COUNTS = "usage_numerical_counts"
    USAGE_LANGUAGE = "usage_language"

    # In the Overview Tab
    OVERVIEW_ALL = "overview_all"


class EnvironmentStatusEnum(str, Enum):
    ACTIVE = "Active"
    SUSPENDED = "Suspended"


# statuses specifically when generating the suite (or generating variants)
class SuiteStatusEnum(str, Enum):
    PREPARING = "Preparing"
    GENERATING_SUITE = "Generating Suite"
    GENERATING_VARIANTS = "Generating Variants"
    GENERATING_FRAMEWORK = "Generating Framework"
    REBASELINING = "Rebaselining"
    ERROR = "Error"
    READY = "Ready"


class ReEvaluateOptionEnum(str, Enum):
    SINGLE = "single"
    TEST_RUN = "test_run"
    SUITE_RUN = "suite_run"


class InteractionTypeEnum(str, Enum):
    CHAT = "chat"
    PHONE = "phone"
