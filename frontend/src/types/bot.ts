// Bot-related types

export interface BotType {
  id: string;
  name: string;
  description?: string;
  isEdit?: boolean;
  isNew?: boolean;
  isDelete?: boolean;
  isDuplicate?: boolean;
  duplicateId?: string;
  interaction_type?: string;
  designation?: string;
}

export interface OverviewSuspendBot {
  id: string;
  name: string;
  environments: OverviewSuspendEnvironment[];
}

export interface OverviewSuspendEnvironment {
  id: string;
  name: string;
  url: string;
  status: string;
  status_last_changed_at?: Date;
  status_last_changed_by?: string;
}

export interface OverviewAllBot {
  id: string;
  name: string;
  description?: string;
  unique_languages: string[];
  suites: OverviewAllSuite[];
  environment_count: number;
  test_count: number;
  variant_count: number;
  iteration_count: number;
}

export interface OverviewAllSuite {
  id: string;
  name: string;
  unique_languages: string[];
  test_count: number;
  variant_count: number;
  iteration_count: number;
  last_executed_suite_run_id?: string;
  last_executed_at?: Date;
  last_executed_by?: string;
  last_executed_status?: string;
  last_executed_status_info?: string;
  last_executed_completed_evaluations?: number;
  last_executed_total_evaluations?: number;
  last_executed_pass_rate?: number;
  last_executed_environment_id?: string;
  last_executed_environment_name?: string;
}
