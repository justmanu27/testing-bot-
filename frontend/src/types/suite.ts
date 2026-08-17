// Suite-related types

import type { TestRunType } from "./test";

export interface SuiteType {
  id: string;
  name: string;
  description?: string;
  status?: string;
  status_info?: string;
  default_success_criteria?: string;
  default_variant_count?: number;
  default_iteration_count?: number;
  default_baselines_enabled?: boolean;
  default_variant_language_settings?: { language: string; count: number }[];
  idle_timeout_seconds?: number;
  total_timeout_seconds?: number;
}

export interface SuiteRunType {
  environment_id: string;
  suite_id: string;
  id: string;
  name?: string;
  description?: string;
  completed_at: string;
  status?: string;
  status_info?: string;
  suite_run_id: string;
  pass_rate?: number;
  initiation_type?: string;
  created_by: string;
  created_at: string;
  test_runs?: TestRunType[];
  last_updated_at: string;
  last_updated_by: string;
  average_replayed_elapsed_seconds?: number;
  execution_environment?: string;
  total_evaluations?: number;
  completed_evaluations?: number;
  concurrency_limit?: number;
  concurrency_count?: number;
}

export interface ScheduleType {
  id: string;
  suite_id: string;
  environment_id: string;
  schedule: string;
  timezone?: string;
  concurrency_limit?: number;
}

export interface AllSuites {
  bot_id: string;
  bot_name: string;
  suites: SuiteType[];
}

export interface ListAllSuites {
  data: AllSuites[];
}

export interface FrameworkStepType {
  step_name: string;
  instructions: string;
}

export interface FrameworkType {
  id: string;
  active: boolean;
  content: string;
  created_at: string;
  created_by: string;
  last_updated_at: string;
  last_updated_by: string;
  suite_id: string;
  steps: FrameworkStepType[];
}

export interface OverviewScheduledSuiteRunsSub {
  schedule_id: string;
  cron_schedule: string;
  timezone: string;
  number_past_runs: number;
  last_ran_at: Date;
  next_run_at: Date;
  bot_id: string;
  bot_name: string;
  suite_id: string;
  suite_name: string;
  environment_id: string;
  environment_name: string;
  created_by: string;
  created_at: Date;
}

export interface OverviewScheduledSuiteRuns {
  items: OverviewScheduledSuiteRunsSub[];
}
