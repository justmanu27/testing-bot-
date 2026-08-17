/**
 * BullMQ Worker for processing evaluation jobs.
 *
 * This worker:
 * 1. Connects to Redis and listens for jobs on the "evaluations" queue
 * 2. Processes evaluation jobs using the same logic as the Lambda handler
 * 3. Respects concurrency limits stored in Redis
 * 4. Automatically retries failed jobs with exponential backoff
 * 5. Uses separate browser instances for true parallel execution
 */

import "dotenv/config";

// Configuration from environment
const WORKER_CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY || "10", 10);
const HEADLESS = process.env.HEADLESS !== "false"; // Default true, set HEADLESS=false to see browser
const BROWSER_IDLE_TIMEOUT = parseInt(process.env.BROWSER_IDLE_TIMEOUT || "60000", 10);
// Concurrency wait backoff settings (when suite concurrency limit is reached)
const CONCURRENCY_INITIAL_DELAY_MS = 10_000; // Start with 10 seconds
const CONCURRENCY_MAX_DELAY_MS = 60_000; // Cap at 60 seconds
const CONCURRENCY_BACKOFF_MULTIPLIER = 1.5; // Multiply delay by this each attempt

// Startup config
console.log("=== WORKER CONFIG ===");
console.log(`WORKER_CONCURRENCY: ${WORKER_CONCURRENCY} (jobs + browsers)`);
console.log(`HEADLESS: ${HEADLESS}`);
console.log(
  `BROWSER_IDLE_TIMEOUT: ${BROWSER_IDLE_TIMEOUT}ms (${BROWSER_IDLE_TIMEOUT === 0 ? "close immediately" : `${BROWSER_IDLE_TIMEOUT / 1000}s`})`,
);
console.log(
  `CONCURRENCY_DELAY: ${CONCURRENCY_INITIAL_DELAY_MS / 1000}s -> ${CONCURRENCY_MAX_DELAY_MS / 1000}s (x${CONCURRENCY_BACKOFF_MULTIPLIER} backoff, +0-50% jitter)`,
);
console.log(`REDIS: ${process.env.REDIS_URL || "redis://localhost:6379"}`);
console.log("=====================");

import { Worker, Job, DelayedError } from "bullmq";
import { getConversationHTML, playReplayJson, waitTillHTMLRendered, sendAlert, EmptyPageError } from "./utils/utils.js";
import {
  makeBackendRequest,
  tryAcquireConcurrencySlot,
  decreaseExecutionConcurrency,
  isEnvironmentActive,
  uploadScreenshot,
} from "./utils/storage.js";
import {
  acquireBrowser,
  releaseBrowser,
  createPageInBrowser,
  closeBrowser,
  navigateToUrl,
  takeScreenshot,
  getPoolStats,
} from "./utils/browser.js";
import { Environment, Suite, Actor, Variant, SuiteRun, EvaluationResult, AuthReplay } from "./types/index.js";

// Queue name - must match backend
const QUEUE_NAME = "evaluations";

// Redis connection config
const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const [hostPort] = redisUrl.replace("redis://", "").split("@").reverse();
const [host, portStr] = hostPort.split(":");
const port = parseInt(portStr || "6379", 10);

// ============================================
// Concurrency Tracking
// ============================================
let activeJobs = 0;
let totalJobsProcessed = 0;

// Log stats periodically (every N jobs) to reduce noise
const STATS_LOG_INTERVAL = 10;

function logStats(): void {
  if (totalJobsProcessed % STATS_LOG_INTERVAL === 0 && totalJobsProcessed > 0) {
    const stats = getPoolStats();
    console.log(
      `[Stats] Processed: ${totalJobsProcessed} | Active: ${activeJobs} | Browsers: ${stats.inUse}/${stats.total}`,
    );
  }
}

// Job data interface
interface EvaluationJobData {
  suite_id: string;
  test_id: string;
  variant_id: string;
  environment_id: string;
  suite_run_id: string;
  test_run_id: string;
  variant_run_id: string;
  actor: Actor;
  initiation_type: string;
  iteration_number: number;
  concurrency_limit: number;
  // Tracks how many times this job has waited for a concurrency slot (for backoff)
  concurrencyWaitAttempts?: number;
}

async function processEvaluationJob(job: Job<EvaluationJobData>): Promise<void> {
  const data = job.data;
  const { suite_id, variant_id, variant_run_id, environment_id, suite_run_id, actor, initiation_type } = data;

  // Track concurrent jobs
  activeJobs++;

  let poolId: number | null = null;
  let slotAcquired = false; // Track if we acquired a concurrency slot

  try {
    // Check if environment is active
    const isActive = await isEnvironmentActive(environment_id);
    if (!isActive) {
      console.log(`Environment ${environment_id} is not active, skipping job`);
      return;
    }

    // Atomically try to acquire a concurrency slot (prevents race conditions)
    const slotResult = await tryAcquireConcurrencySlot(suite_run_id);
    if (!slotResult) {
      // Suite run no longer exists - silently skip
      return;
    }

    if (!slotResult.acquired) {
      // Limit reached - delay the job with exponential backoff
      const attempts = (data.concurrencyWaitAttempts || 0) + 1;

      // Calculate delay with exponential backoff: 10s -> 15s -> 22.5s -> 33.75s -> 50.6s -> 60s (capped)
      const baseDelay = Math.min(
        CONCURRENCY_INITIAL_DELAY_MS * Math.pow(CONCURRENCY_BACKOFF_MULTIPLIER, attempts - 1),
        CONCURRENCY_MAX_DELAY_MS,
      );

      // Add jitter of +0% to +50% to prevent thundering herd
      const jitter = Math.floor(Math.random() * baseDelay * 0.5);
      const delayMs = Math.round(baseDelay + jitter);

      // Only log first attempt and then every 5th to reduce noise
      if (attempts === 1 || attempts % 5 === 0) {
        console.log(`[Queue] Waiting for slot (${slotResult.current}/${slotResult.max}), attempt ${attempts}`);
      }

      // Update job data with attempt count for next time
      await job.updateData({ ...data, concurrencyWaitAttempts: attempts });

      // Move job to delayed queue - it will be picked up again after the delay
      await job.moveToDelayed(Date.now() + delayMs, job.token);

      // Throw DelayedError to tell BullMQ not to complete/fail the job (it's been moved)
      throw new DelayedError();
    }

    // Mark that we acquired a slot - must be released in finally
    slotAcquired = true;

    // Check if suite run is still running
    const suiteRun = await makeBackendRequest<SuiteRun>(`/v1/suite_runs/${suite_run_id}`, "GET", {}, actor);
    if (suiteRun?.status === "Stopped") {
      console.log("Suite Run is stopped, skipping evaluation");
      return;
    }
    if (!suiteRun || suiteRun.message === "Resource SuiteRun not found") {
      console.log("Suite Run was deleted or not found, skipping evaluation");
      return;
    }

    // Get environment and suite info
    const environment = await makeBackendRequest<Environment>(`/v1/environments/${environment_id}`, "GET", {}, actor);
    if (!environment?.id || !environment?.url) {
      throw new Error(`Invalid environment response for ${environment_id}`);
    }

    const suite = await makeBackendRequest<Suite>(`/v1/suites/${suite_id}`, "GET", {}, actor);
    if (!suite?.id) {
      throw new Error(`Invalid suite response for ${suite_id}`);
    }

    // Acquire a browser from the pool (each evaluation gets its own browser for true parallelism)
    const acquired = await acquireBrowser(HEADLESS);
    poolId = acquired.poolId;

    // Run the evaluation with its own browser instance
    await runEvaluation(
      acquired.browser,
      poolId,
      variant_id,
      variant_run_id,
      suite_run_id,
      environment,
      suite,
      initiation_type,
      actor,
    );
  } catch (error) {
    // DelayedError is expected when we move a job to delayed queue - just re-throw
    if (error instanceof DelayedError) {
      throw error;
    }

    console.error(`Error processing job ${job.id}:`, error);

    // Send cloud error to variant run
    await makeBackendRequest(
      `/v1/evaluations/cloud_error`,
      "POST",
      {
        variant_run_id,
        initiation_type,
        message: error instanceof Error ? error.message : String(error),
      },
      actor,
    );

    // Re-throw to let BullMQ handle retry
    throw error;
  } finally {
    // Release the concurrency slot if we acquired one
    if (slotAcquired) {
      await decreaseExecutionConcurrency(suite_run_id, 1);
    }

    // Release the browser back to the pool
    if (poolId !== null) {
      releaseBrowser(poolId);
    }

    // Always decrement active jobs counter
    activeJobs--;
    totalJobsProcessed++;
    logStats();
  }
}

async function runEvaluation(
  browser: import("puppeteer-core").Browser,
  poolId: number,
  variant_id: string,
  variant_run_id: string,
  suite_run_id: string,
  environment: Environment,
  suite: Suite,
  initiation_type: string,
  actor: Actor,
): Promise<void> {
  const evalStartTime = Date.now();
  const evalId = variant_run_id.slice(-8);

  // Get variant info
  const variant = await makeBackendRequest<Variant>(`/v1/variants/${variant_id}`, "GET", {}, actor);

  if (!variant || !variant.replay_json || !variant.replay_json.events || !Array.isArray(variant.replay_json.events)) {
    throw new Error(`Invalid variant replay json for variant: ${variant_id}`);
  }

  // Handle auto login if needed (in this browser instance)
  await handleAutoLogin(browser, environment, suite, actor);

  const page = await createPageInBrowser(browser);

  let evaluationId: string | undefined;
  let screenshots: Buffer[] = [];

  try {
    // Navigate to environment URL
    await navigateToUrl(page, environment.url);
    await waitTillHTMLRendered(page);

    // Run replay steps
    const result = await playReplayJson(page, variant.replay_json, false, suite);
    screenshots = result.screenshots;

    // Get conversation HTML
    const conversationHTML = await getConversationHTML(page);

    // Send evaluation result
    const evaluationResult = await makeBackendRequest<EvaluationResult>(
      `/v1/evaluations`,
      "POST",
      {
        variant_run_id,
        initiation_type,
        html_blob: conversationHTML,
        replayed_elapsed_seconds: result.elapsedWaitTime.reduce((acc, time) => acc + time, 0) / 1000,
        replayed_elapsed_seconds_separated: result.elapsedWaitTime.map((time) => time / 1000),
      },
      actor,
    );
    evaluationId = evaluationResult?.id;
    const elapsed = ((Date.now() - evalStartTime) / 1000).toFixed(1);
    console.log(`[Eval] ${evalId} completed in ${elapsed}s`);
  } catch (error) {
    if (error instanceof EmptyPageError) {
      const evaluationResult = await makeBackendRequest<EvaluationResult>(
        `/v1/evaluations/cloud_error`,
        "POST",
        {
          variant_run_id,
          initiation_type,
          message: error instanceof Error ? error.message : String(error),
        },
        actor,
      );
      evaluationId = evaluationResult?.id;
    } else {
      const evaluationResult = await makeBackendRequest<EvaluationResult>(
        `/v1/evaluations/cloud_error`,
        "POST",
        {
          variant_run_id,
          initiation_type,
          message: error instanceof Error ? error.message : String(error),
        },
        actor,
      );
      evaluationId = evaluationResult?.id;

      await sendAlert(
        `Error in runEvaluation!\nVariant ID: \`${variant_id}\`\nVariant Run ID: \`${variant_run_id}\`\nSuite Run ID: \`${suite_run_id}\`\n\`\`\`${error instanceof Error ? error.message : String(error)}\`\`\``,
      );
    }
  } finally {
    // Take final screenshot if none captured
    if (screenshots.length === 0) {
      try {
        const finalScreenshot = await takeScreenshot(page);
        screenshots.push(finalScreenshot);
      } catch (screenshotError) {
        console.error("Failed to take final screenshot:", screenshotError);
      }
    }

    // Upload screenshots
    if (evaluationId && screenshots.length > 0) {
      for (let i = 0; i < screenshots.length; i++) {
        try {
          await uploadScreenshot(screenshots[i], `${evaluationId}/${i + 1}.png`);
        } catch (uploadError) {
          console.error(`Failed to upload screenshot ${i + 1}:`, uploadError);
        }
      }
    }

    await page.close();
  }
}

async function handleAutoLogin(
  browser: import("puppeteer-core").Browser,
  environment: Environment,
  suite: Suite,
  actor: Actor,
): Promise<void> {
  if (!environment.has_auth_replay || !environment.auth_url) {
    return;
  }

  const auth_replay_data = await makeBackendRequest<AuthReplay>(
    `/v1/environments/${environment.id}/auth_replay`,
    "GET",
    {},
    actor,
  );

  if (!auth_replay_data || !auth_replay_data.auth_replay_json) {
    throw new Error(`Invalid auth replay data for environment ${environment.id}`);
  }

  let page = await createPageInBrowser(browser);
  await navigateToUrl(page, environment.auth_url);
  await waitTillHTMLRendered(page);

  const { successRate } = await playReplayJson(page, auth_replay_data.auth_replay_json, true, suite);

  // Retry if success rate is low
  if (successRate < 50) {
    await page.close();
    page = await createPageInBrowser(browser);
    await navigateToUrl(page, environment.auth_url);
    await waitTillHTMLRendered(page);
    await playReplayJson(page, auth_replay_data.auth_replay_json, true, suite);
  }

  await waitTillHTMLRendered(page);
  await page.close();
}

// Graceful shutdown
async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, shutting down gracefully...`);
  await closeBrowser();
  process.exit(0);
}

// Main worker startup
async function main(): Promise<void> {
  console.log("Starting evaluation worker...");
  console.log(`Connecting to Redis at ${host}:${port}`);

  const worker = new Worker<EvaluationJobData>(
    QUEUE_NAME,
    async (job) => {
      await processEvaluationJob(job);
    },
    {
      connection: {
        host,
        port,
      },
      concurrency: WORKER_CONCURRENCY,
      limiter: {
        max: WORKER_CONCURRENCY * 2,
        duration: 1000,
      },
    },
  );

  console.log(`Worker configured with concurrency: ${WORKER_CONCURRENCY}`);

  worker.on("completed", (job) => {
    console.log(`Job ${job.id} completed successfully`);
  });

  worker.on("failed", (job, err) => {
    console.error(`Job ${job?.id} failed with error:`, err.message);
  });

  worker.on("error", (err) => {
    console.error("Worker error:", err);
  });

  // Handle shutdown signals
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  console.log("Worker started and waiting for jobs...");
}

main().catch((err) => {
  console.error("Failed to start worker:", err);
  process.exit(1);
});
