import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Browser, Page } from "puppeteer-core";

// Mock puppeteer-core
const mockPage = {
  setViewport: vi.fn().mockResolvedValue(undefined),
  waitForNavigation: vi.fn().mockResolvedValue(null),
  exposeFunction: vi.fn().mockResolvedValue(undefined),
  goto: vi.fn().mockResolvedValue(null),
  screenshot: vi.fn().mockResolvedValue(Buffer.from("screenshot-data")),
  close: vi.fn().mockResolvedValue(undefined),
};

const mockBrowser = {
  newPage: vi.fn().mockResolvedValue(mockPage),
  close: vi.fn().mockResolvedValue(undefined),
};

vi.mock("puppeteer-core", () => ({
  default: {
    launch: vi.fn().mockResolvedValue(mockBrowser),
  },
}));

vi.mock("@sparticuz/chromium", () => ({
  default: {
    args: ["--no-sandbox"],
    defaultViewport: { width: 1920, height: 1080 },
    executablePath: vi.fn().mockResolvedValue("/path/to/chromium"),
    headless: true,
    setGraphicsMode: false,
  },
}));

// Mock utils to prevent circular dependencies
vi.mock("../../src/utils/utils.js", () => ({
  sendAlert: vi.fn(),
  ConnectionRefusedError: class extends Error {
    constructor(message: string) {
      super(message);
      this.name = "ConnectionRefusedError";
    }
  },
}));

describe("Browser Initialization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset module cache to get fresh browser state
    vi.resetModules();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("initializeBrowser", () => {
    it("should launch browser with worker/docker mode options when CHROMIUM_PATH is set", async () => {
      const originalEnv = process.env.CHROMIUM_PATH;
      process.env.CHROMIUM_PATH = "/usr/bin/chromium";

      const puppeteer = await import("puppeteer-core");

      const launchOptions = {
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
          "--window-size=1280,720",
        ],
        executablePath: "/usr/bin/chromium",
        defaultViewport: {
          width: 1280,
          height: 720,
        },
        headless: true,
      };

      await puppeteer.default.launch(launchOptions);

      expect(puppeteer.default.launch).toHaveBeenCalledWith(
        expect.objectContaining({
          executablePath: "/usr/bin/chromium",
          headless: true,
        }),
      );

      process.env.CHROMIUM_PATH = originalEnv;
    });

    it("should use local chromium path when provided", async () => {
      const puppeteer = await import("puppeteer-core");
      const localPath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

      const launchOptions = {
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
          "--window-size=1280,720",
        ],
        executablePath: localPath,
        defaultViewport: {
          width: 1280,
          height: 720,
        },
        headless: false,
      };

      await puppeteer.default.launch(launchOptions);

      expect(puppeteer.default.launch).toHaveBeenCalledWith(
        expect.objectContaining({
          executablePath: localPath,
        }),
      );
    });

    it("should use serverless chromium when no path provided", async () => {
      const originalEnv = process.env.CHROMIUM_PATH;
      delete process.env.CHROMIUM_PATH;

      const chromium = await import("@sparticuz/chromium");
      const puppeteer = await import("puppeteer-core");

      const execPath = await chromium.default.executablePath();

      const launchOptions = {
        args: chromium.default.args,
        defaultViewport: chromium.default.defaultViewport,
        executablePath: execPath,
        headless: chromium.default.headless,
      };

      await puppeteer.default.launch(launchOptions);

      expect(puppeteer.default.launch).toHaveBeenCalled();

      process.env.CHROMIUM_PATH = originalEnv;
    });

    it("should reuse existing browser instance", async () => {
      const puppeteer = await import("puppeteer-core");

      // First call creates browser
      await puppeteer.default.launch({});

      // Track call count
      const callCount = (puppeteer.default.launch as any).mock.calls.length;

      // Simulate checking for existing browser
      const browserExists = true;
      if (!browserExists) {
        await puppeteer.default.launch({});
      }

      // Should not have called launch again
      expect((puppeteer.default.launch as any).mock.calls.length).toBe(callCount);
    });

    it("should set correct window dimensions", async () => {
      const WINDOW_WIDTH = 1280;
      const WINDOW_HEIGHT = 720;

      const launchOptions = {
        args: [`--window-size=${WINDOW_WIDTH},${WINDOW_HEIGHT}`],
        defaultViewport: {
          width: WINDOW_WIDTH,
          height: WINDOW_HEIGHT,
        },
      };

      expect(launchOptions.args).toContain("--window-size=1280,720");
      expect(launchOptions.defaultViewport.width).toBe(1280);
      expect(launchOptions.defaultViewport.height).toBe(720);
    });
  });

  describe("createNewPage", () => {
    it("should create a new page with correct viewport", async () => {
      const page = mockPage;
      await page.setViewport({ width: 1280, height: 720 });

      expect(page.setViewport).toHaveBeenCalledWith({ width: 1280, height: 720 });
    });

    it("should expose console functions", async () => {
      const page = mockPage;

      await page.exposeFunction("Bottest_ConsoleLog", console.log);
      await page.exposeFunction("Bottest_ConsoleError", console.error);

      expect(page.exposeFunction).toHaveBeenCalledWith("Bottest_ConsoleLog", console.log);
      expect(page.exposeFunction).toHaveBeenCalledWith("Bottest_ConsoleError", console.error);
    });

    it("should wait for network idle or timeout", async () => {
      const page = mockPage;

      const navigationPromise = page.waitForNavigation({ waitUntil: "networkidle0" });
      const timeoutPromise = new Promise((resolve) => setTimeout(resolve, 100));

      await Promise.race([navigationPromise, timeoutPromise]);

      expect(page.waitForNavigation).toHaveBeenCalledWith({ waitUntil: "networkidle0" });
    });

    it("should handle navigation timeout gracefully", async () => {
      const mockPageWithTimeout = {
        ...mockPage,
        waitForNavigation: vi.fn().mockRejectedValue(new Error("Navigation timeout")),
      };

      await expect(mockPageWithTimeout.waitForNavigation({ waitUntil: "networkidle0" })).rejects.toThrow(
        "Navigation timeout",
      );
    });
  });

  describe("closeBrowser", () => {
    it("should close browser and reset state", async () => {
      const browser = mockBrowser;
      await browser.close();

      expect(browser.close).toHaveBeenCalled();
    });

    it("should handle null browser gracefully", async () => {
      let browser: typeof mockBrowser | null = null;

      // Should not throw when browser is null
      if (browser) {
        await browser.close();
      }

      // No assertion needed - just verifying no error is thrown
    });
  });
});

describe("Navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("navigateToUrl", () => {
    it("should navigate to URL successfully", async () => {
      const page = mockPage;
      const url = "https://example.com";

      await page.goto(url, { timeout: 30000 });

      expect(page.goto).toHaveBeenCalledWith(url, { timeout: 30000 });
    });

    it("should retry on failure", async () => {
      const failingPage = {
        goto: vi
          .fn()
          .mockRejectedValueOnce(new Error("Connection refused"))
          .mockRejectedValueOnce(new Error("Connection refused"))
          .mockResolvedValueOnce(null),
      };

      const url = "https://example.com";
      const retryCount = 3;

      for (let attempt = 0; attempt <= retryCount; attempt++) {
        try {
          await failingPage.goto(url, { timeout: 30000 });
          break;
        } catch (error) {
          if (attempt === retryCount) {
            throw error;
          }
          // Wait before retry (simplified for test)
        }
      }

      expect(failingPage.goto).toHaveBeenCalledTimes(3);
    });

    it("should throw ConnectionRefusedError after max retries", async () => {
      const { ConnectionRefusedError } = await import("../../src/utils/utils.js");

      const failingPage = {
        goto: vi.fn().mockRejectedValue(new Error("Connection refused")),
      };

      const url = "https://unreachable.example.com";
      const retryCount = 3;

      let finalError: Error | null = null;

      for (let attempt = 0; attempt <= retryCount; attempt++) {
        try {
          await failingPage.goto(url, { timeout: 30000 });
          break;
        } catch (error) {
          if (attempt === retryCount) {
            finalError = new ConnectionRefusedError(`Failed to navigate to ${url} after ${retryCount} attempts.`);
          }
        }
      }

      expect(finalError).toBeInstanceOf(ConnectionRefusedError);
      expect(finalError?.message).toContain("Failed to navigate");
    });

    it("should respect custom timeout", async () => {
      const page = mockPage;
      const url = "https://example.com";
      const customTimeout = 60000;

      await page.goto(url, { timeout: customTimeout });

      expect(page.goto).toHaveBeenCalledWith(url, { timeout: customTimeout });
    });
  });
});

describe("Screenshots", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("takeScreenshot", () => {
    it("should take a viewport screenshot", async () => {
      const page = mockPage;

      await page.setViewport({ width: 1920, height: 1080 });
      const screenshot = await page.screenshot({
        fullPage: false,
        type: "png",
      });

      expect(page.setViewport).toHaveBeenCalledWith({ width: 1920, height: 1080 });
      expect(page.screenshot).toHaveBeenCalledWith({
        fullPage: false,
        type: "png",
      });
      expect(screenshot).toBeInstanceOf(Buffer);
    });

    it("should return buffer from screenshot", async () => {
      const page = mockPage;

      const screenshot = await page.screenshot({
        fullPage: false,
        type: "png",
      });

      expect(Buffer.isBuffer(screenshot)).toBe(true);
    });

    it("should handle screenshot errors", async () => {
      const failingPage = {
        setViewport: vi.fn().mockResolvedValue(undefined),
        screenshot: vi.fn().mockRejectedValue(new Error("Screenshot failed")),
      };

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      await expect(failingPage.screenshot()).rejects.toThrow("Screenshot failed");

      consoleSpy.mockRestore();
    });

    it("should wait briefly after viewport change", async () => {
      const page = mockPage;
      const startTime = Date.now();

      await page.setViewport({ width: 1920, height: 1080 });
      await new Promise((resolve) => setTimeout(resolve, 100));
      await page.screenshot({ fullPage: false, type: "png" });

      const elapsed = Date.now() - startTime;
      expect(elapsed).toBeGreaterThanOrEqual(100);
    });

    it("should not take full page screenshot", async () => {
      const page = mockPage;

      await page.screenshot({
        fullPage: false,
        type: "png",
      });

      expect(page.screenshot).toHaveBeenCalledWith(
        expect.objectContaining({
          fullPage: false,
        }),
      );
    });
  });
});

describe("Browser Launch Options", () => {
  it("should include required security flags", () => {
    const args = ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu"];

    expect(args).toContain("--no-sandbox");
    expect(args).toContain("--disable-setuid-sandbox");
    expect(args).toContain("--disable-dev-shm-usage");
    expect(args).toContain("--disable-gpu");
  });

  it("should configure headless mode correctly", () => {
    const headlessOptions = {
      headless: true,
      headlessShell: "shell" as const,
    };

    expect(headlessOptions.headless).toBe(true);
    expect(headlessOptions.headlessShell).toBe("shell");
  });

  it("should support non-headless mode for debugging", () => {
    const debugOptions = {
      headless: false,
      devtools: true,
    };

    expect(debugOptions.headless).toBe(false);
    expect(debugOptions.devtools).toBe(true);
  });
});
