// Variant-related types

import type { EvaluationType } from "./evaluation";

export interface ReplayEvent {
  type: string;
  text?: string;
  content?: string;
  timestamp?: number;
  selector?: string;
  [key: string]: unknown;
}

export interface ReplayJson {
  events: ReplayEvent[];
  [key: string]: unknown;
}

export interface VariantType {
  id: string;
  test_id: string;
  language: string;
  iteration_number: number;
  replay_json?: ReplayJson;
  created_at: string;
  created_by: string;
  last_updated_at: string;
  last_updated_by: string;
}

export interface VariantRuns {
  status: string;
  id: string;
  evaluations: EvaluationType[];
  variant_id: string;
}
