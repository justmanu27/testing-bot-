import puppeteer, { Browser, Page } from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import * as path from "path";
import * as fs from "fs";
import { sendAlert, ConnectionRefusedError } from "./utils.js";
import { LaunchOptions } from "../types/index.js";

// ============================================
// Browser Pool for Parallel Execution
// ============================================
// Each evaluation gets its own browser instance for process-level isolation,
// independent memory, and simpler per-job code.

interface PooledBrowser {
  browser: Browser;
  id: number;
  inUse: boolean;
  createdAt: number;
  lastReleasedAt: number | null;
  idleTimeoutId: ReturnType<typeof setTimeout> | null;
}

const browserPool: PooledBrowser[] = [];
let nextBrowserId = 0;
let cachedLaunchOptions: LaunchOptions | null = null;
let isServerless = false;

// Pool configuration - matches WORKER_CONCURRENCY (each job gets its own browser)
const MAX_BROWSERS = parseInt(process.env.WORKER_CONCURRENCY || "10", 10);
const BROWSER_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes
// How long to keep browser open after becoming idle (default: 60 seconds, 0 = close immediately)
const BROWSER_IDLE_TIMEOUT_MS = parseInt(process.env.BROWSER_IDLE_TIMEOUT || "60000", 10);

/**
 * Find the local Chromium executable
 */
function findLocalChromium(): string | null {
  const baseDir = path.resolve(process.cwd(), "node_modules/localChromium/chromium");
  if (!fs.existsSync(baseDir)) return null;

  try {
    const versionDirs = fs.readdirSync(baseDir);
    for (const versionDir of versionDirs) {
      const chromePath = path.join(baseDir, versionDir, "chrome-win", "chrome.exe");
      if (fs.existsSync(chromePath)) {
        return chromePath;
      }
    }
  } catch (error) {
    console.warn("Error searching for local Chromium:", error);
  }
  return null;
}

/**
 * Resolve relative path to absolute
 */
function resolveChromiumPath(chromiumPath: string): string {
  if (path.isAbsolute(chromiumPath)) return chromiumPath;
  return path.resolve(process.cwd(), chromiumPath);
}

/**
 * Build and cache launch options
 */
async function getLaunchOptions(headless: boolean): Promise<LaunchOptions> {
  if (cachedLaunchOptions) return cachedLaunchOptions;

  let chromiumPath = process.env.CHROMIUM_PATH || findLocalChromium();
  if (chromiumPath) {
    chromiumPath = resolveChromiumPath(chromiumPath);
  }

  if (chromiumPath && fs.existsSync(chromiumPath)) {
    isServerless = false;
    cachedLaunchOptions = {
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--window-size=1280,720",
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
      ],
      executablePath: chromiumPath,
      defaultViewport: { width: 1280, height: 720 },
      headless: headless,
      protocolTimeout: 300_000,
    };
  } else {
    isServerless = true;
    chromium.setGraphicsMode = false;
    cachedLaunchOptions = {
      args: [
        ...chromium.args,
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
      ],
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless as boolean | "shell" | undefined,
      protocolTimeout: 300_000,
    };
  }

  return cachedLaunchOptions;
}

/**
 * Launch a new browser instance
 */
async function launchBrowser(headless: boolean): Promise<PooledBrowser> {
  const options = await getLaunchOptions(headless);
  const browser = await puppeteer.launch(options);
  const id = ++nextBrowserId;

  const pooled: PooledBrowser = {
    browser,
    id,
    inUse: true,
    createdAt: Date.now(),
    lastReleasedAt: null,
    idleTimeoutId: null,
  };

  browserPool.push(pooled);
  // Only log first browser launch
  if (browserPool.length === 1) {
    console.log(`[Browser] Pool initialized (max: ${MAX_BROWSERS})`);
  }

  return pooled;
}

/**
 * Acquire a browser from the pool (or launch a new one)
 * Returns the browser and its pool ID for later release
 */
export async function acquireBrowser(headless = true): Promise<{ browser: Browser; poolId: number }> {
  // Try to find an idle browser
  for (const pooled of browserPool) {
    if (!pooled.inUse && pooled.browser.connected) {
      // Check if too old
      if (Date.now() - pooled.createdAt > BROWSER_MAX_AGE_MS) {
        await closeBrowserById(pooled.id);
        continue;
      }

      // Cancel idle timeout since browser is being reacquired
      if (pooled.idleTimeoutId) {
        clearTimeout(pooled.idleTimeoutId);
        pooled.idleTimeoutId = null;
      }

      pooled.inUse = true;
      pooled.lastReleasedAt = null;
      return { browser: pooled.browser, poolId: pooled.id };
    }
  }

  // Clean up disconnected browsers
  for (let i = browserPool.length - 1; i >= 0; i--) {
    if (!browserPool[i].browser.connected) {
      browserPool.splice(i, 1);
    }
  }

  // Launch new if under limit
  if (browserPool.length < MAX_BROWSERS) {
    const pooled = await launchBrowser(headless);
    return { browser: pooled.browser, poolId: pooled.id };
  }

  // Pool is full, wait for one to become available
  return new Promise((resolve) => {
    const interval = setInterval(async () => {
      for (const pooled of browserPool) {
        if (!pooled.inUse && pooled.browser.connected) {
          clearInterval(interval);
          pooled.inUse = true;
          resolve({ browser: pooled.browser, poolId: pooled.id });
          return;
        }
      }
    }, 100);
  });
}

/**
 * Release a browser back to the pool
 */
export function releaseBrowser(poolId: number): void {
  const pooled = browserPool.find((p) => p.id === poolId);
  if (pooled) {
    pooled.inUse = false;
    pooled.lastReleasedAt = Date.now();

    // Clear any existing idle timeout
    if (pooled.idleTimeoutId) {
      clearTimeout(pooled.idleTimeoutId);
      pooled.idleTimeoutId = null;
    }

    // Start idle timeout timer (if timeout > 0)
    if (BROWSER_IDLE_TIMEOUT_MS > 0) {
      pooled.idleTimeoutId = setTimeout(async () => {
        // Only close if still idle (not reacquired)
        if (!pooled.inUse && pooled.browser.connected) {
          await closeBrowserById(poolId);
        }
      }, BROWSER_IDLE_TIMEOUT_MS);
    } else {
      // Close immediately if timeout is 0
      closeBrowserById(poolId).catch(() => {
        // Ignore close errors
      });
    }
  }
}

/**
 * Close a specific browser and remove from pool
 */
export async function closeBrowserById(poolId: number): Promise<void> {
  const index = browserPool.findIndex((p) => p.id === poolId);
  if (index !== -1) {
    const pooled = browserPool[index];

    // Clear any pending idle timeout
    if (pooled.idleTimeoutId) {
      clearTimeout(pooled.idleTimeoutId);
      pooled.idleTimeoutId = null;
    }

    try {
      await pooled.browser.close();
    } catch (e) {
      // Ignore close errors
    }
    browserPool.splice(index, 1);
  }
}

/**
 * Create a page in a specific browser
 */
export async function createPageInBrowser(browser: Browser): Promise<Page> {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });

  try {
    await page.exposeFunction("Bottest_ConsoleLog", console.log);
    await page.exposeFunction("Bottest_ConsoleError", console.error);
  } catch (error) {
    // Functions may already be exposed
  }

  return page;
}

/**
 * Close all browsers in the pool
 */
export async function closeBrowser(): Promise<void> {
  const closePromises = browserPool.map(async (pooled) => {
    // Clear any pending idle timeout
    if (pooled.idleTimeoutId) {
      clearTimeout(pooled.idleTimeoutId);
      pooled.idleTimeoutId = null;
    }

    try {
      await pooled.browser.close();
    } catch (e) {
      // Ignore
    }
  });
  await Promise.all(closePromises);
  browserPool.length = 0;
  console.log("[Browser] All closed");
}

/**
 * Get pool statistics
 */
export function getPoolStats(): { total: number; inUse: number; available: number } {
  const inUse = browserPool.filter((p) => p.inUse).length;
  return {
    total: browserPool.length,
    inUse,
    available: browserPool.length - inUse,
  };
}

// ============================================
// Legacy API (backward compatibility)
// ============================================

let legacyBrowser: Browser | null = null;

export async function initializeBrowser(
  local = false,
  localChromiumPath: string | null = null,
  headless = true,
): Promise<Browser> {
  if (legacyBrowser && legacyBrowser.connected) {
    return legacyBrowser;
  }

  let chromiumPath = process.env.CHROMIUM_PATH || localChromiumPath || findLocalChromium();
  if (chromiumPath) {
    chromiumPath = resolveChromiumPath(chromiumPath);
  }

  const options = await getLaunchOptions(headless);

  legacyBrowser = await puppeteer.launch(options);
  return legacyBrowser;
}

export async function createNewPage(): Promise<Page> {
  const browser = await initializeBrowser();
  return createPageInBrowser(browser);
}

// Navigation with retry
export async function navigateToUrl(page: Page, url: string, retryCount = 3, timeout = 30_000): Promise<void> {
  for (let attempt = 0; attempt <= retryCount; attempt++) {
    try {
      await page.goto(url, { timeout });
      return;
    } catch (error) {
      if (attempt === retryCount) {
        await sendAlert(`Navigation to ${url} failed: ${error instanceof Error ? error.message : String(error)}`);
        throw new ConnectionRefusedError(`Failed to navigate to ${url} after ${retryCount} attempts.`);
      }
      console.warn(`Navigation failed, retrying ${attempt + 1}/${retryCount}...`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

export async function takeScreenshot(page: Page): Promise<Buffer> {
  await page.setViewport({ width: 1920, height: 1080 });
  await new Promise((r) => setTimeout(r, 100));
  const screenshot = await page.screenshot({ fullPage: false, type: "png" });
  return Buffer.from(screenshot);
}
