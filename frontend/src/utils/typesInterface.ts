// Re-export all types from the new location for backward compatibility
// This file is deprecated - import from '@/types' instead

export type {
  // Bot types
  BotType,
  OverviewSuspendBot,
  OverviewSuspendEnvironment,
  OverviewAllBot,
  OverviewAllSuite,

  // Environment types
  EnvironmentType,
  AddEnvironmentData,

  // Variant types
  VariantRuns,
  VariantType,
  ReplayJson,
  ReplayEvent,

  // Test types
  Message,
  Conversation,
  BaselineType,
  TestType,
  TestRunType,
  TestRun,
  EditTestData,
  Test,
  TestImprovement,
  TestRegression,
  TestFailure,
  TestPerformance,
  AllSuiteBaselines,
  ListAllSuiteBaselines,

  // Evaluation types
  EvaluationType,
  SubEvaluationType,
  ProblematicSnippet,
  EvaluationPerformance,
  EvaluationError,
  FeedbackType,
  ListFeedbackType,

  // Suite types
  SuiteType,
  SuiteRunType,
  ScheduleType,
  AllSuites,
  ListAllSuites,
  FrameworkStepType,
  FrameworkType,
  OverviewScheduledSuiteRunsSub,
  OverviewScheduledSuiteRuns,

  // Global and common types
  CookieFunctions,
  Option,
  NavigationItem,
  ServiceItem,
  GlobalStateType,
  OrganizationMembership,
  OverviewData,
  FailureCategory,
  FailureCategoryEvaluation,
  PerformanceType,
  AnalyticsReportType,
  LanguageComparisonChartProps,
  OverViewResultChartProps,
  UsageEvaluationPerformProps,
  TestStatus,
  BoxDataType,
  SuccessChartDataType,
  PerformanceChartDataType,
  UsageChartDataType,
  SpecificSuiteDataType,
  UsageTimeSavedEntry,
  UsageTimeSavedSub,
  UsageTimeSaved,
  UsageEvaluationsFlagged,
  UsageNumericalCounts,
  UsageLanguage,
  OverviewRecentlyCompletedSub,
  OverviewCurrentlyRunningSub,
  OverviewCurrentlyRunning,
  OverviewSuspend,
  OverviewAll,
} from "@/types";

// Additional types for suite operations
export interface AddSuiteData {
  bot_id: string;
  name: string;
  description?: string;
  default_success_criteria?: string;
  default_variant_count?: number;
  default_iteration_count?: number;
  default_variant_language_settings?: { language: string; count: number }[];
  default_baselines_enabled?: boolean;
}

export interface RebaselineData {
  test_ids?: string[];
  include_all_tests?: boolean;
  replace_existing?: boolean;
  failures_only?: boolean;
  main_language_only?: boolean;
}
