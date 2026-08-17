// Global state and common types

import type { BotType, OverviewAllBot, OverviewSuspendBot, OverviewAllSuite } from "./bot";
import type { EnvironmentType } from "./environment";
import type { SuiteType, ScheduleType } from "./suite";
import type {
  BaselineType,
  TestType,
  Test,
  TestImprovement,
  TestRegression,
  TestFailure,
  TestPerformance,
} from "./test";
import type { EvaluationPerformance, EvaluationError } from "./evaluation";

// Re-export for convenience
export type { OverviewSuspendBot, OverviewAllBot, OverviewAllSuite } from "./bot";
export type { SuiteType, ScheduleType } from "./suite";

export interface CookieFunctions {
  getCookie: (key: string) => string | null;
  setCookie: (key: string, value: string) => void;
  removeCookie: (key: string) => void;
  removeAllCookie: () => void;
}

export interface Option {
  id: string | null;
  name: string | null;
}

export interface NavigationItem {
  name: string;
  href: string;
  icon: JSX.Element;
  current: boolean;
  isDisabled?: boolean;
}

export interface ServiceItem {
  id: number;
  name: string;
  href: string;
  icon: JSX.Element;
  current: boolean;
  isDisabled?: boolean;
}

export interface OrganizationMembership {
  id: string;
  organization_id: string;
  user_id: string;
  role: string;
  [key: string]: unknown;
}

export interface GlobalStateType {
  selectedBot: BotType | null;
  selectedSuite: SuiteType | null;
  selectedEnvironment: EnvironmentType | null;
  setSelectedBot: React.Dispatch<React.SetStateAction<BotType | null>>;
  setSelectedSuite: React.Dispatch<React.SetStateAction<SuiteType | null>>;
  setSelectedEnvironment: React.Dispatch<React.SetStateAction<EnvironmentType | null>>;
  addBotRow: (bot: BotType, botLists?: BotType[]) => void;
  botLists: BotType[];
  setBotLists: React.Dispatch<React.SetStateAction<BotType[]>>;
  updateBotRow: (bot: BotType) => void;
  deleteBotRow: (id: string) => void;
  suiteLists: SuiteType[];
  setSuiteLists: React.Dispatch<React.SetStateAction<SuiteType[]>>;
  updateSuiteRow: (suite: Partial<SuiteType> & { id: string }) => void;
  deleteSuiteRow: (id: string) => void;
  addSuiteRow: (suite: SuiteType) => void;
  environmentLists: EnvironmentType[];
  setEnvironmentLists: React.Dispatch<React.SetStateAction<EnvironmentType[]>>;
  updateEnvironmentRow: (
    environment: Partial<EnvironmentType> & { id: string },
    environmentLists?: EnvironmentType[],
  ) => void;
  addEnvironmentRow: (environment: EnvironmentType) => void;
  deleteEnvironmentRow: (id: string) => void;
  copyBot: (bot: BotType, botLists?: BotType[]) => void;
  copySuite: (suite: SuiteType) => void;
  baselines: BaselineType[];
  setBaselines: React.Dispatch<React.SetStateAction<BaselineType[]>>;
  deleteBaselineData: (id: string) => void;
  addNewBaseline: (baseline: BaselineType, baselines?: BaselineType[]) => void;
  testData: TestType[] | null;
  setTestData: React.Dispatch<React.SetStateAction<TestType[] | null>>;
  deleteTestRuns: (testId: string, testData?: TestType[] | null) => void;
  updateTestdata: (test: Partial<TestType> & { id: string }, testData?: TestType[] | null) => void;
  isApiLoading: boolean;
  setIsApiLoading: React.Dispatch<React.SetStateAction<boolean>>;
  organizationMemberships: OrganizationMembership[] | undefined;
  organizationId: string | undefined;
  userId: string | undefined;
  loaderMessage: string | null;
  setLoaderMessage: React.Dispatch<React.SetStateAction<string | null>>;
  suiteRunSchedule: ScheduleType | null;
  setSuiteRunSchedule: React.Dispatch<React.SetStateAction<ScheduleType | null>>;
  selectedTestId: string | null;
  setSelectedTestId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedTestName: string | null;
  setSelectedTestName: React.Dispatch<React.SetStateAction<string | null>>;
  selectedVariantId: string | null;
  setSelectedVariantId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedBaselineId: string | null;
  setSelectedBaselineId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedSuiteRunId: string | null;
  setSelectedSuiteRunId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedTestRunId: string | null;
  setSelectedTestRunId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedVariantRunId: string | null;
  setSelectedVariantRunId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedEvaluationId: string | null;
  setSelectedEvaluationId: React.Dispatch<React.SetStateAction<string | null>>;
  defaultGeneratingMessage: string;
  setDefaultGeneratingMessage: React.Dispatch<React.SetStateAction<string>>;
  defaultGeneratingDescription: string;
  setDefaultGeneratingDescription: React.Dispatch<React.SetStateAction<string>>;
}

// Analytics and Overview types

export interface OverviewData {
  total_test_count: number;
  total_variant_count: number;
  total_evaluation_count: number;
  test_pass_rate?: number | undefined;
  comparison_test_pass_rate: number;
  delta_test_pass_rate: number;
  evaluation_pass_rate: number;
  comparison_evaluation_pass_rate: number;
  delta_evaluation_pass_rate: number;
  run_statuses: string[];
  test_status_counts: number[];
  comparison_test_status_counts: number[];
  evaluation_status_counts: number[];
  comparison_evaluation_status_counts: number[];
  languages: string[];
  language_counts: number[];
  comparison_language_counts: number[];
  language_pass_rates: number[];
  comparison_language_pass_rates: number[];
}

export interface FailureCategoryEvaluation {
  id: string;
  evaluation_id: string;
  test_id: string;
  test_name: string;
  test_run_id: string;
  variant_run_id: string;
  status: string;
  status_info?: string;
  timestamp?: string;
  variant_language?: string;
  failure_summary?: string;
}

export interface FailureCategory {
  name: string;
  description: string;
  evaluations: FailureCategoryEvaluation[];
}

export interface PerformanceType {
  average_run_time: number;
  comparison_average_run_time: number;
  improvement_rate: number;
  buckets: string[];
  values: number[];
  comparison_values: number[];
  test_performances: TestPerformance[];
  slowest_evaluations: EvaluationPerformance[];
  threshold_percent: number;
  threshold_seconds: number;
}

export interface AnalyticsReportType {
  suite_run_id: string;
  suite_run_timestamp: string;
  suite_run_completed_at?: string;
  suite_run_name: string;
  suite_run_description?: string;
  suite_run_status: string;
  suite_run_status_info?: string;
  suite_run_pass_rate?: number;
  suite_run_concurrency_limit?: number;
  suite_run_failure_categories?: FailureCategory[];
  comparison_run_id: string;
  comparison_run_timestamp: string;
  comparison_run_completed_at?: string;
  comparison_run_name: string;
  comparison_run_description?: string;
  comparison_run_status: string;
  comparison_run_status_info?: string;
  comparison_run_pass_rate?: number;
  comparison_run_concurrency_limit?: number;

  tests: Test[];
  overview: OverviewData;
  improvements: {
    test_improvements: TestImprovement[];
    test_regressions: TestRegression[];
  };
  failures: {
    test_failures: TestFailure[];
  };
  performance: PerformanceType;
  evaluation_errors: EvaluationError[];

  bot: BotType;
  suite: SuiteType;
  environment: EnvironmentType;
}

// Chart props types

export interface LanguageComparisonChartProps {
  languages: string[];
  pass_rates: number[];
  comparison_pass_rates: number[];
}

export interface OverViewResultChartProps {
  list: number[] | undefined;
  labelData: string[] | undefined;
  name: string | undefined;
  id: string | undefined;
  onHover?: (index: number | null) => void;
  highlightIndex: number | null;
}

export interface UsageEvaluationPerformProps {
  list: number[];
  categories: string[];
}

export interface TestStatus {
  name: string;
  data: number[];
  color: string;
}

export interface BoxDataType {
  suite_run_id: string;
  suite_run_name: string;
  values: number[];
}

export interface SuccessChartDataType {
  suite_id: string;
  suite_name: string;
  environment_id: string;
  environment_name: string;
  suite_run_ids: string[];
  suite_run_names: string[];
  timestamps: string[];
  evaluations_performed: number[];
  test_statuses: TestStatus[];
  evaluation_pass_rates: number[];
}

export interface PerformanceChartDataType {
  boxes: BoxDataType[];
  timestamps: string[];
  suite_run_ids: string[];
  suite_run_names: string[];
  completion_times: number[];
}

export interface UsageChartDataType {
  suite_id: string;
  suite_name: string;
  environment_id: string;
  environment_name: string;
  test_runs: string[];
}

export interface SpecificSuiteDataType {
  reporting_comparison_suite_run_id: string;
  reporting_comparison_environment_id: string;
  reporting_comparison_configuration: string;
  reporting_performance_threshold_percent: number;
  reporting_performance_threshold_seconds: number;
}

// Usage types

export interface UsageTimeSavedEntry {
  timestamp: string;
  time_saved: number;
  is_forecasted: boolean;
  suite_run_count: number;
  evaluation_count: number;
}

export interface UsageTimeSavedSub {
  entries: UsageTimeSavedEntry[];
  delta?: number;
}

export interface UsageTimeSaved {
  current_month: UsageTimeSavedSub;
  last_month: UsageTimeSavedSub;
  all_time: UsageTimeSavedSub;
}

export interface UsageEvaluationsFlagged {
  categories: string[];
  evaluations_performed: number[];
  evaluations_flagged: number[];
}

export interface UsageNumericalCounts {
  bot_count: number;
  delta_bot_count: number;
  suite_count: number;
  delta_suite_count: number;
  test_count: number;
  delta_test_count: number;
  environment_count: number;
  delta_environment_count: number;
  generated_reports_count: number;
  delta_generated_reports_count: number;
  generated_variants_count: number;
  delta_generated_variants_count: number;
}

export interface UsageLanguage {
  languages: string[];
  evaluation_counts: number[];
  language_count: number;
  language_count_delta: number;
  language_evaluations_flagged: number;
  language_evaluations_flagged_delta: number;
}

// Overview types

export interface OverviewRecentlyCompletedSub {
  suite_run_id: string;
  suite_run_name?: string;
  bot_id: string;
  bot_name: string;
  suite_id: string;
  suite_name: string;
  environment_id: string;
  environment_name: string;
  created_by: string;
  created_at: Date;
  initiation_type: string;
  concurrency_limit?: number;
  execution_environment: string;
  completed_at: Date;
  completed_evaluations: number;
  total_evaluations: number;
  status: string;
  status_info?: string;
  pass_rate?: number;
}

export interface OverviewCurrentlyRunningSub {
  suite_run_id: string;
  suite_run_name?: string;
  bot_id: string;
  bot_name: string;
  suite_id: string;
  suite_name: string;
  environment_id: string;
  environment_name: string;
  created_by: string;
  created_at: Date;
  initiation_type: string;
  concurrency_limit?: number;
  execution_environment: string;
  completed_evaluations: number;
  total_evaluations: number;
  status: string;
  status_info?: string;
}

export interface OverviewCurrentlyRunning {
  items: OverviewCurrentlyRunningSub[];
  recently_completed: OverviewRecentlyCompletedSub[];
}

export interface OverviewSuspend {
  bots: OverviewSuspendBot[];
}

export interface OverviewAll {
  bots: OverviewAllBot[];
  all_bots: BotType[];
  all_suites: SuiteType[];
  all_environments: EnvironmentType[];
}
