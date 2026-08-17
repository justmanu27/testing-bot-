// Test-related types

import type { VariantType, VariantRuns } from './variant';

export interface Message {
  role: string;
  content: string;
}

export interface Conversation {
  messages: Message[];
}

export interface BaselineType {
  id: string;
  name: string;
  html_blob: string;
  conversation_json?: Conversation;
  test_id: string;
  created_at: string;
  created_by: string;
  last_updated_at: string;
  last_updated_by: string;
}

export interface TestRunType {
  environment_id: string;
  id: string;
  created_at: string;
  created_by: string;
  completed_at?: string;
  status?: string;
  status_info?: string;
  pass_rate?: number;
  suite_run_id: string;
  initiation_type?: string;
  test_id: string;
  test_name?: string;
}

export interface TestType {
  created_at: string;
  created_by: string;
  full_run_enabled: boolean;
  id: string;
  name: string;
  iteration_count: number;
  variant_count: number;
  last_updated_at: string;
  last_updated_by: string;
  success_criteria: string;
  suite_id: string;
  use_default_iteration_count: boolean;
  use_default_success_criteria: boolean;
  use_default_variant_count: boolean;
  use_default_baselines_enabled: boolean;
  baselines_enabled: boolean;
  test_runs?: TestRunType[];
  status: string;
  status_info?: string;
  variants?: VariantType[];
  testRunId?: string;
  recent_test_runs?: TestRunType[];
}

export interface TestRun {
  id: string;
  test_id: string;
  variant_runs: VariantRuns[];
  status: string;
  created_at: string;
  created_by: string;
  status_info: string;
  last_updated_at: string;
  last_updated_by: string;
  suite_run_id?: string;
}

export interface EditTestData {
  id?: string;
  suite_id: string;
  name: string;
  success_criteria: string;
  variant_count: number;
  iteration_count: number;
  full_run_enabled: boolean;
  use_default_iteration_count: boolean;
  use_default_success_criteria: boolean;
  use_default_variant_count: boolean;
}

export interface Test {
  test_id: string;
  test_name: string;
  use_default_success_criteria: boolean;
  baseline_count: number;
  variant_count: number;
  iteration_count: number;
  evaluation_count: number;
}

export interface TestImprovement {
  test_id: string;
  test_run_id: string;
  test_name: string;
  pass_rate: number;
  comparison_test_run_id: string;
  comparison_pass_rate: number;
}

export interface TestRegression {
  test_id: string;
  test_run_id: string;
  test_name: string;
  pass_rate: number;
  comparison_test_run_id: string;
  comparison_pass_rate: number;
}

export interface TestFailure {
  test_id: string;
  test_name: string;
  pass_rate: number;
  failure_summary: string;
  test_run_id: string;
}

export interface TestPerformance {
  test_id: string;
  test_run_id: string;
  test_name: string;
  average_run_time: number;
  comparison_average_run_time: number;
  percent_slower: number;
  min_run_time: number;
  max_run_time: number;
}

export interface AllSuiteBaselines {
  test_id: string;
  test_name: string;
  baselines: BaselineType[];
}

export interface ListAllSuiteBaselines {
  data: AllSuiteBaselines[];
}
