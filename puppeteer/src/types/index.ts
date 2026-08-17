import { PuppeteerLaunchOptions } from "puppeteer-core";

/**
 * Base interface for API responses
 */
export interface APIResponse {
  message?: string;
}

export interface Environment extends APIResponse {
  id: string;
  url: string;
  status: string;
  auth_url?: string;
  has_auth_replay?: boolean;
}

export interface Suite extends APIResponse {
  id: string;
  name: string;
  idle_timeout_seconds?: number;
  total_timeout_seconds?: number;
}

export interface AuthReplay extends APIResponse {
  auth_replay_json: ReplayData;
}

export interface Actor {
  id: string;
  org_id: string;
}

export interface Variant extends APIResponse {
  id: string;
  replay_json: ReplayData;
}

export interface SuiteRun extends APIResponse {
  id: string;
  status: string;
}

export interface ConcurrencyResponse {
  max_concurrency: number;
  current_concurrency: number;
}

export interface EvaluationResult extends APIResponse {
  id: string;
  variant_run_id: string;
  initiation_type: string;
  html_blob: string;
  replayed_elapsed_seconds: number;
  replayed_elapsed_seconds_separated: number[];
}

export interface ExecutionConcurrency {
  id: string;
  current_concurrency: number;
  max_concurrency: number;
}

/**
 * Generic request body type for API requests
 */
export type RequestBody = Record<string, unknown>;

// Replay Types

/**
 * Keyboard event recorded during user interaction
 */
export interface KeyboardReplayEvent {
  type: 'keyup' | 'keydown';
  content?: string;
  rawData?: KeyboardEventData;
  elementPath?: ElementPath[];
  delta?: number;
}

/**
 * Raw keyboard event data from the browser
 */
export interface KeyboardEventData {
  bubbles?: boolean;
  cancelable?: boolean;
  code?: string;
  key: string;
  keyCode?: number;
  which?: number;
}

/**
 * Mouse click event recorded during user interaction
 */
export interface MouseReplayEvent {
  type: 'click';
  elementPath?: ElementPath[];
  delta?: number;
}

/**
 * DOM mutation event recorded during user interaction
 */
export interface MutationReplayEvent {
  type: 'mutation';
  count?: number;
  deltaSum?: number;
  delta?: number;
  isShadowDom?: boolean;
}

/**
 * Union type for all recorded replay events
 */
export type ReplayEvent = KeyboardReplayEvent | MouseReplayEvent | MutationReplayEvent;

/**
 * Element path for locating DOM elements, including shadow DOM support
 */
export interface ElementPath {
  shadowed?: boolean;
  selectors: string[];
}

/**
 * Replay JSON data structure containing recorded events
 */
export interface ReplayData {
  events: ReplayEvent[];
}

export interface WaitResult {
  success: boolean;
  elapsedTime: number;
}

// Browser Types
export interface LaunchOptions extends PuppeteerLaunchOptions {
  args: string[];
  executablePath: string;
  defaultViewport: {
    width: number;
    height: number;
  };
}
