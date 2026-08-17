// Evaluation-related types

import type { Conversation } from './test';

export interface ProblematicSnippet {
  snippet: string;
  reason?: string;
  severity?: string;
}

export interface SubEvaluationType {
  id: string;
  evaluation_id: string;
  baseline_id?: string;
  status: string;
  status_info?: string;
  differences?: string[];
  problematic_snippets?: ProblematicSnippet[];
}

export interface EvaluationType {
  id: string;
  html_blob: string;
  conversation_json?: Conversation;
  status: string;
  status_info?: string;
  pass_baseline_id?: string;
  completed_at?: string;
  sub_evaluations?: SubEvaluationType[];
  feedback_provided?: boolean;
  overridden?: boolean;
  overridden_at?: string;
  overridden_by?: string;
  replayed_elapsed_seconds?: number;
  replayed_elapsed_seconds_separated?: number[];
  created_at?: string;
  created_by?: string;
  last_updated_at?: string;
  last_updated_by?: string;
  variant_run_id?: string;
  screenshots?: string[];
  interaction_type?: string;
  transcript_recording_id?: string;
}

export interface EvaluationPerformance {
  evaluation_id: string;
  variant_run_id: string;
  test_run_id: string;
  timestamp: string;
  replayed_elapsed_seconds: number;
  test_name: string;
  variant_language: string;
  iteration_number: number;
}

export interface EvaluationError {
  evaluation_id: string;
  evaluation_status: string;
  evaluation_status_info: string;
  variant_run_id: string;
  test_run_id: string;
  test_id: string;
  test_name: string;
  timestamp: string;
}

export interface FeedbackType {
  id: string;
  suite_id: string;
  evaluation_id?: string;
  variant_run_id?: string;
  test_run_id?: string;
  evaluation_status?: string;
  evaluation_status_info?: string;
  user_comment: string;
  framework_snippets?: string[];
  created_at: string;
  created_by: string;
  last_updated_at: string;
  last_updated_by: string;
}

export interface ListFeedbackType {
  data: FeedbackType[];
}
