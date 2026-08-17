/**
 * Storage and state management utilities for self-hosted deployment.
 *
 * This module provides:
 * - Redis-based concurrency tracking and environment status
 * - Local filesystem storage for screenshots
 * - HTTP client for backend API calls
 *
 * For custom storage backends (e.g., S3, GCS, Azure Blob):
 * Modify the uploadScreenshot function to use your preferred storage provider.
 */

import { Redis } from "ioredis";
import * as fs from "fs";
import * as path from "path";
import { sendAlert } from "./utils.js";
import { Actor, ExecutionConcurrency } from "../types/index.js";

// Redis client for concurrency tracking and environment status
let redis: Redis | null = null;

function getRedis(): Redis {
  if (!redis) {
    const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
    redis = new Redis(redisUrl);
  }
  return redis as Redis;
}

// Storage path for screenshots
const STORAGE_PATH = process.env.STORAGE_PATH || "./storage";
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";

// Concurrency tracking keys
function concurrencyKey(suiteRunId: string): string {
  return `concurrency:${suiteRunId}`;
}

// Environment status keys
function environmentStatusKey(environmentId: string): string {
  return `env_status:${environmentId}`;
}

async function updateExecutionConcurrency(
  suiteRunId: string,
  amount: number,
  operation: "+" | "-",
): Promise<ExecutionConcurrency | undefined> {
  if (!suiteRunId || typeof amount !== "number" || amount < 0) {
    throw new Error(`Invalid input parameters: suiteRunId: ${suiteRunId}, amount: ${amount}`);
  }

  try {
    const client = getRedis();
    const key = concurrencyKey(suiteRunId);
    const data = await client.get(key);

    if (!data) {
      return undefined;
    }

    const parsed = JSON.parse(data);
    const currentCount = parsed.active_count || 0;
    const newCount = operation === "+" ? currentCount + amount : Math.max(0, currentCount - amount);

    parsed.active_count = newCount;
    await client.setex(key, 86400, JSON.stringify(parsed));

    return {
      id: suiteRunId,
      max_concurrency: parsed.concurrency_limit,
      current_concurrency: newCount,
    } as ExecutionConcurrency;
  } catch (error) {
    console.error(`Error ${operation === "+" ? "increasing" : "decreasing"} execution concurrency:`, error);
    sendAlert(
      `Error ${
        operation === "+" ? "increasing" : "decreasing"
      } execution concurrency for suite run: ${suiteRunId} \`\`\`${JSON.stringify(error)}\`\`\``,
    );
  }
}

/**
 * Atomically try to acquire a concurrency slot for a suite run.
 * This prevents race conditions where multiple jobs check and increment non-atomically.
 *
 * Returns { acquired: true, ... } if slot was acquired, { acquired: false, ... } if limit reached.
 */
export async function tryAcquireConcurrencySlot(
  suiteRunId: string,
): Promise<{ acquired: boolean; current: number; max: number } | undefined> {
  if (!suiteRunId) {
    throw new Error(`Invalid suiteRunId: ${suiteRunId}`);
  }

  try {
    const client = getRedis();
    const key = concurrencyKey(suiteRunId);

    // Use a Lua script for atomic check-and-increment
    // This ensures no race condition between checking and incrementing
    const luaScript = `
      local data = redis.call('GET', KEYS[1])
      if not data then
        return nil
      end

      local parsed = cjson.decode(data)
      local activeCount = parsed.active_count or 0
      local limit = parsed.concurrency_limit or 1

      if activeCount >= limit then
        -- Limit reached, return current state without incrementing
        return cjson.encode({ acquired = false, current = activeCount, max = limit })
      end

      -- Increment and save
      parsed.active_count = activeCount + 1
      redis.call('SETEX', KEYS[1], 86400, cjson.encode(parsed))

      return cjson.encode({ acquired = true, current = activeCount + 1, max = limit })
    `;

    const result = await client.eval(luaScript, 1, key);

    if (!result) {
      return undefined;
    }

    const parsed = JSON.parse(result as string);
    return {
      acquired: parsed.acquired,
      current: parsed.current,
      max: parsed.max,
    };
  } catch (error) {
    console.error("Error acquiring concurrency slot:", error);
    sendAlert(`Error acquiring concurrency slot for suite run: ${suiteRunId} \`\`\`${JSON.stringify(error)}\`\`\``);
    return undefined;
  }
}

export async function increaseExecutionConcurrency(
  suiteRunId: string,
  amount: number,
): Promise<ExecutionConcurrency | undefined> {
  return updateExecutionConcurrency(suiteRunId, amount, "+");
}

export async function decreaseExecutionConcurrency(
  suiteRunId: string,
  amount: number,
): Promise<ExecutionConcurrency | undefined> {
  return updateExecutionConcurrency(suiteRunId, amount, "-");
}

export async function getExecutionConcurrency<T = ExecutionConcurrency>(suiteRunId: string): Promise<T | undefined> {
  try {
    const client = getRedis();
    const data = await client.get(concurrencyKey(suiteRunId));

    if (!data) {
      return undefined;
    }

    const parsed = JSON.parse(data);
    return {
      id: suiteRunId,
      max_concurrency: parsed.concurrency_limit,
      current_concurrency: parsed.active_count || 0,
    } as T;
  } catch (error) {
    console.error("Error getting execution concurrency:", error);
    throw error;
  }
}

export async function isEnvironmentActive(environmentId: string): Promise<boolean> {
  try {
    const client = getRedis();
    const data = await client.get(environmentStatusKey(environmentId));

    // If there is no item, we assume the environment is active
    if (!data) {
      return true;
    }

    const parsed = JSON.parse(data);
    return parsed.status === "Active";
  } catch (error) {
    console.error("Error checking environment status:", error);
    return true;
  }
}

export async function makeBackendRequest<T = unknown, B extends object = Record<string, unknown>>(
  path: string,
  method: string,
  body: B,
  actor?: Actor,
): Promise<T | undefined> {
  // Make direct HTTP request to backend API
  // Note: Timeouts are silently ignored since the backend action still completes
  try {
    const url = `${BACKEND_URL}${path}`;
    const upperMethod = method.toUpperCase();

    // Build fetch options - only include body for methods that support it
    const fetchOptions: RequestInit = {
      method: upperMethod,
      headers: {
        "Content-Type": "application/json",
      },
    };

    // GET and HEAD requests cannot have a body
    if (upperMethod !== "GET" && upperMethod !== "HEAD") {
      fetchOptions.body = JSON.stringify(body);
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return (await response.json()) as T;
  } catch (error) {
    // Silently ignore timeout errors - the backend action still completes
    const isTimeout =
      error instanceof Error && (error.message.includes("fetch failed") || error.cause?.toString().includes("TIMEOUT"));

    if (isTimeout) {
      console.log(`API request timed out (action likely completed): ${path}`);
      return undefined;
    }

    // Log other errors but don't throw
    console.error("Error making API request:", error);
    return undefined;
  }
}

/**
 * Save a screenshot to storage.
 *
 * By default, saves to local filesystem at STORAGE_PATH.
 *
 * To use a different storage backend (S3, GCS, Azure Blob, etc.):
 * 1. Install the appropriate SDK (e.g., @aws-sdk/client-s3)
 * 2. Modify this function to upload to your storage provider
 * 3. Update the corresponding download endpoint in the frontend
 */
export async function uploadScreenshot(screenshotBuffer: Buffer, key: string): Promise<void> {
  try {
    const screenshotDir = path.join(STORAGE_PATH, "screenshots");
    const fullPath = path.join(screenshotDir, key);

    // Ensure directory exists
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Write screenshot to file
    fs.writeFileSync(fullPath, screenshotBuffer);

    console.log(`Screenshot saved to: ${fullPath}`);
  } catch (error) {
    console.error("Error saving screenshot:", error instanceof Error ? error.message : String(error));
    throw error;
  }
}
