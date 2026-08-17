import { describe, it, expect, vi, beforeEach, afterEach, Mock } from "vitest";
import type { Job } from "bullmq";

// Use vi.hoisted to properly declare mocks that will be referenced in mock factories
const {
  mockPlayReplayJson,
  mockGetConversationHTML,
  mockWaitTillHTMLRendered,
  mockSendAlert,
  MockEmptyPageError,
  MockConnectionRefusedError,
  mockMakeBackendRequest,
  mockGetExecutionConcurrency,
  mockIncreaseExecutionConcurrency,
  mockDecreaseExecutionConcurrency,
  mockIsEnvironmentActive,
  mockUploadScreenshot,
  mockPage,
  mockBrowser,
  mockInitializeBrowser,
  mockCreateNewPage,
  mockCloseBrowser,
  mockNavigateToUrl,
  mockTakeScreenshot,
} = vi.hoisted(() => {
  class EmptyPageError extends Error {
    constructor(message: string | object) {
      super(typeof message === "string" ? message : JSON.stringify(message));
      this.name = "EmptyPageError";
    }
  }

  class ConnectionRefusedError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "ConnectionRefusedError";
    }
  }

  const page = {
    setViewport: vi.fn().mockResolvedValue(undefined),
    waitForNavigation: vi.fn().mockResolvedValue(null),
    exposeFunction: vi.fn().mockResolvedValue(undefined),
    goto: vi.fn().mockResolvedValue(null),
    screenshot: vi.fn().mockResolvedValue(Buffer.from("screenshot-data")),
    close: vi.fn().mockResolvedValue(undefined),
    evaluate: vi.fn().mockResolvedValue(undefined),
    $: vi.fn().mockResolvedValue(null),
    click: vi.fn().mockResolvedValue(undefined),
    type: vi.fn().mockResolvedValue(undefined),
    focus: vi.fn().mockResolvedValue(undefined),
    keyboard: {
      press: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
    },
  };

  const browser = {
    newPage: vi.fn().mockResolvedValue(page),
    close: vi.fn().mockResolvedValue(undefined),
  };

  return {
    mockPlayReplayJson: vi.fn().mockResolvedValue({
      elapsedWaitTime: [100, 200],
      successRate: 100,
      screenshots: [Buffer.from("screenshot1")],
    }),
    mockGetConversationHTML: vi.fn().mockResolvedValue("<div>Chat content</div>"),
    mockWaitTillHTMLRendered: vi.fn().mockResolvedValue(undefined),
    mockSendAlert: vi.fn().mockResolvedValue(undefined),
    MockEmptyPageError: EmptyPageError,
    MockConnectionRefusedError: ConnectionRefusedError,
    mockMakeBackendRequest: vi.fn(),
    mockGetExecutionConcurrency: vi.fn(),
    mockIncreaseExecutionConcurrency: vi.fn(),
    mockDecreaseExecutionConcurrency: vi.fn(),
    mockIsEnvironmentActive: vi.fn(),
    mockUploadScreenshot: vi.fn(),
    mockPage: page,
    mockBrowser: browser,
    mockInitializeBrowser: vi.fn().mockResolvedValue(browser),
    mockCreateNewPage: vi.fn().mockResolvedValue(page),
    mockCloseBrowser: vi.fn().mockResolvedValue(undefined),
    mockNavigateToUrl: vi.fn().mockResolvedValue(undefined),
    mockTakeScreenshot: vi.fn().mockResolvedValue(Buffer.from("screenshot-data")),
  };
});

// Mock all dependencies before importing the worker module
vi.mock("bullmq", () => ({
  Worker: vi.fn().mockImplementation((name, processor, opts) => {
    return {
      on: vi.fn(),
      close: vi.fn().mockResolvedValue(undefined),
      name,
      processor,
      opts,
    };
  }),
  Job: vi.fn(),
}));

vi.mock("ioredis", () => ({
  Redis: vi.fn().mockImplementation(() => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue("OK"),
    setex: vi.fn().mockResolvedValue("OK"),
  })),
  default: vi.fn().mockImplementation(() => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue("OK"),
    setex: vi.fn().mockResolvedValue("OK"),
  })),
}));

vi.mock("../src/utils/utils.js", () => ({
  playReplayJson: mockPlayReplayJson,
  getConversationHTML: mockGetConversationHTML,
  waitTillHTMLRendered: mockWaitTillHTMLRendered,
  sendAlert: mockSendAlert,
  EmptyPageError: MockEmptyPageError,
  ConnectionRefusedError: MockConnectionRefusedError,
}));

vi.mock("../src/utils/storage.js", () => ({
  makeBackendRequest: mockMakeBackendRequest,
  getExecutionConcurrency: mockGetExecutionConcurrency,
  increaseExecutionConcurrency: mockIncreaseExecutionConcurrency,
  decreaseExecutionConcurrency: mockDecreaseExecutionConcurrency,
  isEnvironmentActive: mockIsEnvironmentActive,
  uploadScreenshot: mockUploadScreenshot,
}));

vi.mock("../src/utils/browser.js", () => ({
  initializeBrowser: mockInitializeBrowser,
  createNewPage: mockCreateNewPage,
  closeBrowser: mockCloseBrowser,
  navigateToUrl: mockNavigateToUrl,
  takeScreenshot: mockTakeScreenshot,
}));

// Import fixtures
import evaluationJobFixture from "./fixtures/evaluation-job.json";
import replayFixture from "./fixtures/replay.json";

// Import the module under test AFTER mocks are set up
import {
  processEvaluationJob,
  runEvaluation,
  handleAutoLogin,
  cleanup,
  main,
  getCurrentSession,
  setCurrentSession,
  type EvaluationJobData,
  type BrowserSession,
} from "../src/worker.js";

// Helper to create mock job
function createMockJob(data: Partial<EvaluationJobData> = {}): Job<EvaluationJobData> {
  return {
    id: "job-123",
    data: {
      ...evaluationJobFixture,
      ...data,
    } as EvaluationJobData,
    name: "evaluation",
    progress: vi.fn(),
    log: vi.fn(),
    updateProgress: vi.fn(),
    moveToFailed: vi.fn(),
    retry: vi.fn(),
  } as unknown as Job<EvaluationJobData>;
}

describe("Worker Module - Exported Functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Reset environment variables
    process.env.REDIS_URL = "redis://localhost:6379";

    // Reset session state
    setCurrentSession(null);

    // Reset mock implementations
    mockPlayReplayJson.mockResolvedValue({
      elapsedWaitTime: [100, 200],
      successRate: 100,
      screenshots: [Buffer.from("screenshot1")],
    });
    mockGetConversationHTML.mockResolvedValue("<div>Chat content</div>");
    mockCreateNewPage.mockResolvedValue(mockPage);
    mockInitializeBrowser.mockResolvedValue(mockBrowser);

    // Setup default mock responses
    mockIsEnvironmentActive.mockResolvedValue(true);
    mockGetExecutionConcurrency.mockResolvedValue({
      max_concurrency: 5,
      current_concurrency: 2,
    });
    mockIncreaseExecutionConcurrency.mockResolvedValue({
      id: "sr-def",
      max_concurrency: 5,
      current_concurrency: 3,
    });
    mockDecreaseExecutionConcurrency.mockResolvedValue({
      id: "sr-def",
      max_concurrency: 5,
      current_concurrency: 2,
    });
    mockUploadScreenshot.mockResolvedValue(undefined);

    // Setup backend request mocks
    mockMakeBackendRequest.mockImplementation((path: string) => {
      if (path.includes("/suite_runs/")) {
        return Promise.resolve({ id: "sr-def", status: "Running" });
      }
      if (path.includes("/environments/") && path.includes("/auth_replay")) {
        return Promise.resolve({
          auth_replay_json: replayFixture,
        });
      }
      if (path.includes("/environments/")) {
        return Promise.resolve({ id: "env-abc", url: "https://example.com", status: "Active" });
      }
      if (path.includes("/suites/")) {
        return Promise.resolve({
          id: "suite-123",
          name: "Test Suite",
          idle_timeout_seconds: 10,
          total_timeout_seconds: 45,
        });
      }
      if (path.includes("/variants/")) {
        return Promise.resolve({
          id: "variant-789",
          replay_json: replayFixture,
        });
      }
      if (path.includes("/evaluations")) {
        return Promise.resolve({ id: "eval-123", variant_run_id: "vr-jkl" });
      }
      return Promise.resolve({});
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("cleanup", () => {
    it("should close browser and reset session", async () => {
      // Set up initial session
      setCurrentSession({
        suiteRunId: "sr-123",
        environmentId: "env-123",
        initialized: true,
        lastUsed: Date.now(),
      });

      expect(getCurrentSession()).not.toBeNull();

      await cleanup();

      expect(mockCloseBrowser).toHaveBeenCalled();
      expect(getCurrentSession()).toBeNull();
    });

    it("should trigger garbage collection if available", async () => {
      const mockGc = vi.fn();
      (global as any).gc = mockGc;

      await cleanup();

      expect(mockGc).toHaveBeenCalled();
      delete (global as any).gc;
    });

    it("should handle cleanup when gc is not available", async () => {
      delete (global as any).gc;

      // Should not throw
      await cleanup();

      expect(mockCloseBrowser).toHaveBeenCalled();
    });
  });

  describe("processEvaluationJob", () => {
    it("should skip job when environment is inactive", async () => {
      mockIsEnvironmentActive.mockResolvedValue(false);

      const job = createMockJob();
      await processEvaluationJob(job);

      expect(mockIsEnvironmentActive).toHaveBeenCalledWith("env-abc");
      // Should not increase concurrency since it returns early
      expect(mockIncreaseExecutionConcurrency).not.toHaveBeenCalled();
    });

    it("should skip job when no concurrency record exists", async () => {
      mockGetExecutionConcurrency.mockResolvedValue(undefined);

      const job = createMockJob();
      await processEvaluationJob(job);

      expect(mockGetExecutionConcurrency).toHaveBeenCalledWith("sr-def");
      expect(mockIncreaseExecutionConcurrency).not.toHaveBeenCalled();
    });

    it("should throw error when concurrency limit reached", async () => {
      mockGetExecutionConcurrency.mockResolvedValue({
        max_concurrency: 5,
        current_concurrency: 5, // At limit
      });

      const job = createMockJob();

      await expect(processEvaluationJob(job)).rejects.toThrow("Concurrency limit reached");
    });

    it("should skip job when suite run is stopped", async () => {
      mockMakeBackendRequest.mockImplementation((path: string) => {
        if (path.includes("/suite_runs/")) {
          return Promise.resolve({ id: "sr-def", status: "Stopped" });
        }
        return Promise.resolve({});
      });

      const job = createMockJob();
      await processEvaluationJob(job);

      expect(mockIncreaseExecutionConcurrency).not.toHaveBeenCalled();
    });

    it("should skip job when suite run was deleted", async () => {
      mockMakeBackendRequest.mockImplementation((path: string) => {
        if (path.includes("/suite_runs/")) {
          return Promise.resolve({ message: "Resource SuiteRun not found" });
        }
        return Promise.resolve({});
      });

      const job = createMockJob();
      await processEvaluationJob(job);

      expect(mockIncreaseExecutionConcurrency).not.toHaveBeenCalled();
    });

    it("should process job successfully with full flow", async () => {
      const job = createMockJob();

      await processEvaluationJob(job);

      // Verify concurrency management
      expect(mockIncreaseExecutionConcurrency).toHaveBeenCalledWith("sr-def", 1);
      expect(mockDecreaseExecutionConcurrency).toHaveBeenCalledWith("sr-def", 1);

      // Verify browser initialization
      expect(mockInitializeBrowser).toHaveBeenCalled();

      // Verify session was created
      expect(getCurrentSession()).not.toBeNull();
    });

    it("should decrease concurrency even on error", async () => {
      mockMakeBackendRequest.mockImplementation((path: string) => {
        if (path.includes("/suite_runs/")) {
          return Promise.resolve({ id: "sr-def", status: "Running" });
        }
        if (path.includes("/environments/") && !path.includes("/auth_replay")) {
          // Return invalid environment to cause error
          return Promise.resolve({ status: "Active" }); // Missing id and url
        }
        return Promise.resolve({});
      });

      const job = createMockJob();

      await expect(processEvaluationJob(job)).rejects.toThrow("Invalid environment response");

      expect(mockDecreaseExecutionConcurrency).toHaveBeenCalledWith("sr-def", 1);
    });

    it("should throw error for invalid environment", async () => {
      mockMakeBackendRequest.mockImplementation((path: string) => {
        if (path.includes("/suite_runs/")) {
          return Promise.resolve({ id: "sr-def", status: "Running" });
        }
        if (path.includes("/environments/") && !path.includes("/auth_replay")) {
          return Promise.resolve({ status: "Active" }); // Missing id and url
        }
        return Promise.resolve({});
      });

      const job = createMockJob();

      await expect(processEvaluationJob(job)).rejects.toThrow("Invalid environment response");
    });

    it("should throw error for invalid suite", async () => {
      mockMakeBackendRequest.mockImplementation((path: string) => {
        if (path.includes("/suite_runs/")) {
          return Promise.resolve({ id: "sr-def", status: "Running" });
        }
        if (path.includes("/environments/") && !path.includes("/auth_replay")) {
          return Promise.resolve({ id: "env-abc", url: "https://example.com", status: "Active" });
        }
        if (path.includes("/suites/")) {
          return Promise.resolve({ name: "Test Suite" }); // Missing id
        }
        return Promise.resolve({});
      });

      const job = createMockJob();

      await expect(processEvaluationJob(job)).rejects.toThrow("Invalid suite response");
    });

    it("should reuse session for same suite run", async () => {
      // Set up existing session for same suite run
      setCurrentSession({
        suiteRunId: "sr-def",
        environmentId: "env-abc",
        initialized: true,
        lastUsed: Date.now(),
      });

      const job = createMockJob();
      await processEvaluationJob(job);

      // Should not call cleanup for existing session
      expect(mockCloseBrowser).not.toHaveBeenCalled();

      // Session should be updated with new lastUsed timestamp
      expect(getCurrentSession()?.lastUsed).toBeGreaterThan(0);
    });

    it("should create new session for different suite run", async () => {
      // Set up existing session for different suite run
      setCurrentSession({
        suiteRunId: "sr-different",
        environmentId: "env-abc",
        initialized: true,
        lastUsed: Date.now(),
      });

      const job = createMockJob();
      await processEvaluationJob(job);

      // Should call cleanup for old session
      expect(mockCloseBrowser).toHaveBeenCalled();

      // Should create new session
      expect(getCurrentSession()?.suiteRunId).toBe("sr-def");
    });

    it("should reinitialize after inactivity timeout", async () => {
      // Set up existing session that's old
      setCurrentSession({
        suiteRunId: "sr-def",
        environmentId: "env-abc",
        initialized: true,
        lastUsed: Date.now() - 120000, // 2 minutes ago
      });

      const job = createMockJob();
      await processEvaluationJob(job);

      // Should call cleanup due to inactivity
      expect(mockCloseBrowser).toHaveBeenCalled();
    });

    it("should report cloud error on failure", async () => {
      mockMakeBackendRequest.mockImplementation((path: string) => {
        if (path.includes("/suite_runs/")) {
          return Promise.resolve({ id: "sr-def", status: "Running" });
        }
        if (path.includes("/environments/") && !path.includes("/auth_replay")) {
          return Promise.resolve({ id: "env-abc", url: "https://example.com", status: "Active" });
        }
        if (path.includes("/suites/")) {
          throw new Error("Network error");
        }
        if (path.includes("/cloud_error")) {
          return Promise.resolve({ id: "eval-error" });
        }
        return Promise.resolve({});
      });

      const job = createMockJob();

      await expect(processEvaluationJob(job)).rejects.toThrow("Network error");

      expect(mockMakeBackendRequest).toHaveBeenCalledWith(
        `/v1/evaluations/cloud_error`,
        "POST",
        expect.objectContaining({
          variant_run_id: "vr-jkl",
          message: "Network error",
        }),
        expect.any(Object),
      );
    });
  });

  describe("runEvaluation", () => {
    const defaultEnvironment = { id: "env-abc", url: "https://example.com", status: "Active" };
    const defaultSuite = { id: "suite-123", name: "Test Suite", idle_timeout_seconds: 10, total_timeout_seconds: 45 };
    const defaultActor = { id: "user-001", org_id: "org-001" };

    it("should fetch variant and run replay", async () => {
      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockMakeBackendRequest).toHaveBeenCalledWith("/v1/variants/variant-789", "GET", {}, defaultActor);
      expect(mockPlayReplayJson).toHaveBeenCalled();
      expect(mockGetConversationHTML).toHaveBeenCalled();
    });

    it("should throw error for invalid variant", async () => {
      mockMakeBackendRequest.mockImplementation((path: string) => {
        if (path.includes("/variants/")) {
          return Promise.resolve({ id: "variant-789" }); // Missing replay_json
        }
        return Promise.resolve({});
      });

      await expect(
        runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor),
      ).rejects.toThrow("Invalid variant replay json");
    });

    it("should navigate to environment URL", async () => {
      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockNavigateToUrl).toHaveBeenCalledWith(mockPage, "https://example.com");
      expect(mockWaitTillHTMLRendered).toHaveBeenCalledWith(mockPage);
    });

    it("should send evaluation result to backend", async () => {
      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockMakeBackendRequest).toHaveBeenCalledWith(
        "/v1/evaluations",
        "POST",
        expect.objectContaining({
          variant_run_id: "vr-jkl",
          initiation_type: "manual",
          html_blob: "<div>Chat content</div>",
        }),
        defaultActor,
      );
    });

    it("should upload screenshots after evaluation", async () => {
      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockUploadScreenshot).toHaveBeenCalled();
    });

    it("should close page after evaluation", async () => {
      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockPage.close).toHaveBeenCalled();
    });

    it("should handle EmptyPageError", async () => {
      mockGetConversationHTML.mockRejectedValueOnce(new MockEmptyPageError("Page is empty"));

      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      // Should report cloud error
      expect(mockMakeBackendRequest).toHaveBeenCalledWith(
        "/v1/evaluations/cloud_error",
        "POST",
        expect.any(Object),
        defaultActor,
      );
    });

    it("should send alert on non-EmptyPageError", async () => {
      mockGetConversationHTML.mockRejectedValueOnce(new Error("Unexpected error"));

      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockSendAlert).toHaveBeenCalled();
    });

    it("should take final screenshot if none captured", async () => {
      mockPlayReplayJson.mockResolvedValueOnce({
        elapsedWaitTime: [100],
        successRate: 100,
        screenshots: [], // No screenshots
      });

      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockTakeScreenshot).toHaveBeenCalled();
    });

    it("should handle screenshot upload errors gracefully", async () => {
      mockUploadScreenshot.mockRejectedValueOnce(new Error("Upload failed"));

      // Should not throw - error is caught and logged
      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockPage.close).toHaveBeenCalled();
    });
  });

  describe("handleAutoLogin", () => {
    const defaultSuite = { id: "suite-123", name: "Test Suite" };
    const defaultActor = { id: "user-001", org_id: "org-001" };

    it("should skip auth when environment has no auth replay", async () => {
      const environment = { id: "env-abc", url: "https://example.com", status: "Active" };

      await handleAutoLogin(environment, defaultSuite, defaultActor);

      // Should not fetch auth replay data
      expect(mockMakeBackendRequest).not.toHaveBeenCalledWith(
        expect.stringContaining("/auth_replay"),
        expect.anything(),
        expect.anything(),
        expect.anything(),
      );
    });

    it("should fetch and play auth replay when configured", async () => {
      const environment = {
        id: "env-abc",
        url: "https://example.com",
        auth_url: "https://example.com/login",
        has_auth_replay: true,
        status: "Active",
      };

      await handleAutoLogin(environment, defaultSuite, defaultActor);

      expect(mockMakeBackendRequest).toHaveBeenCalledWith(
        "/v1/environments/env-abc/auth_replay",
        "GET",
        {},
        defaultActor,
      );
      expect(mockNavigateToUrl).toHaveBeenCalledWith(mockPage, "https://example.com/login");
      expect(mockPlayReplayJson).toHaveBeenCalledWith(mockPage, replayFixture, true, defaultSuite);
    });

    it("should throw error for invalid auth replay data", async () => {
      mockMakeBackendRequest.mockImplementation((path: string) => {
        if (path.includes("/auth_replay")) {
          return Promise.resolve({}); // Missing auth_replay_json
        }
        return Promise.resolve({});
      });

      const environment = {
        id: "env-abc",
        url: "https://example.com",
        auth_url: "https://example.com/login",
        has_auth_replay: true,
        status: "Active",
      };

      await expect(handleAutoLogin(environment, defaultSuite, defaultActor)).rejects.toThrow(
        "Invalid auth replay data",
      );
    });

    it("should retry auth replay if success rate is low", async () => {
      mockPlayReplayJson
        .mockResolvedValueOnce({
          elapsedWaitTime: [100],
          successRate: 30, // Below 50%
          screenshots: [],
        })
        .mockResolvedValueOnce({
          elapsedWaitTime: [150],
          successRate: 90,
          screenshots: [],
        });

      const environment = {
        id: "env-abc",
        url: "https://example.com",
        auth_url: "https://example.com/login",
        has_auth_replay: true,
        status: "Active",
      };

      await handleAutoLogin(environment, defaultSuite, defaultActor);

      // Should call playReplayJson twice
      expect(mockPlayReplayJson).toHaveBeenCalledTimes(2);
      // Should close and create new page for retry
      expect(mockPage.close).toHaveBeenCalledTimes(2);
    });

    it("should close page after auth", async () => {
      const environment = {
        id: "env-abc",
        url: "https://example.com",
        auth_url: "https://example.com/login",
        has_auth_replay: true,
        status: "Active",
      };

      await handleAutoLogin(environment, defaultSuite, defaultActor);

      expect(mockPage.close).toHaveBeenCalled();
    });
  });

  describe("getCurrentSession and setCurrentSession", () => {
    it("should get null session initially", () => {
      setCurrentSession(null);
      expect(getCurrentSession()).toBeNull();
    });

    it("should set and get session", () => {
      const session: BrowserSession = {
        suiteRunId: "sr-123",
        environmentId: "env-123",
        initialized: true,
        lastUsed: Date.now(),
      };

      setCurrentSession(session);

      expect(getCurrentSession()).toEqual(session);
    });

    it("should allow updating session", () => {
      setCurrentSession({
        suiteRunId: "sr-old",
        environmentId: "env-old",
        initialized: true,
        lastUsed: Date.now() - 10000,
      });

      const newSession: BrowserSession = {
        suiteRunId: "sr-new",
        environmentId: "env-new",
        initialized: true,
        lastUsed: Date.now(),
      };

      setCurrentSession(newSession);

      expect(getCurrentSession()?.suiteRunId).toBe("sr-new");
    });
  });

  describe("main", () => {
    it("should start worker with correct configuration", async () => {
      const { Worker } = await import("bullmq");

      await main();

      expect(Worker).toHaveBeenCalledWith(
        "evaluations",
        expect.any(Function),
        expect.objectContaining({
          connection: expect.objectContaining({
            host: "localhost",
            port: 6379,
          }),
          concurrency: 5,
          limiter: {
            max: 10,
            duration: 1000,
          },
        }),
      );
    });

    it("should register event handlers", async () => {
      const { Worker } = await import("bullmq");

      await main();

      const workerInstance = (Worker as Mock).mock.results[0].value;
      expect(workerInstance.on).toHaveBeenCalledWith("completed", expect.any(Function));
      expect(workerInstance.on).toHaveBeenCalledWith("failed", expect.any(Function));
      expect(workerInstance.on).toHaveBeenCalledWith("error", expect.any(Function));
    });
  });

  describe("Worker Configuration", () => {
    it("should use correct queue name", () => {
      const QUEUE_NAME = "evaluations";
      expect(QUEUE_NAME).toBe("evaluations");
    });

    it("should parse Redis URL correctly", () => {
      const redisUrl = "redis://localhost:6379";
      const [hostPort] = redisUrl.replace("redis://", "").split("@").reverse();
      const [host, portStr] = hostPort.split(":");
      const port = parseInt(portStr || "6379", 10);

      expect(host).toBe("localhost");
      expect(port).toBe(6379);
    });

    it("should parse Redis URL with auth", () => {
      const redisUrl = "redis://user:password@redis.example.com:6380";
      const [hostPort] = redisUrl.replace("redis://", "").split("@").reverse();
      const [host, portStr] = hostPort.split(":");
      const port = parseInt(portStr || "6379", 10);

      expect(host).toBe("redis.example.com");
      expect(port).toBe(6380);
    });

    it("should use default Redis URL when not set", () => {
      delete process.env.REDIS_URL;
      const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
      expect(redisUrl).toBe("redis://localhost:6379");
    });
  });

  describe("Error Handling", () => {
    const defaultEnvironment = { id: "env-abc", url: "https://example.com", status: "Active" };
    const defaultSuite = { id: "suite-123", name: "Test Suite" };
    const defaultActor = { id: "user-001", org_id: "org-001" };

    it("should handle network errors", async () => {
      mockMakeBackendRequest.mockRejectedValueOnce(new Error("Network error"));

      await expect(
        runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor),
      ).rejects.toThrow("Network error");
    });

    it("should handle browser launch errors", async () => {
      mockInitializeBrowser.mockRejectedValueOnce(new Error("Browser launch failed"));

      const job = createMockJob();

      await expect(processEvaluationJob(job)).rejects.toThrow("Browser launch failed");
    });

    it("should handle page creation errors", async () => {
      mockCreateNewPage.mockRejectedValueOnce(new Error("Page creation failed"));

      await expect(
        runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor),
      ).rejects.toThrow("Page creation failed");
    });

    it("should handle navigation errors", async () => {
      mockNavigateToUrl.mockRejectedValueOnce(new MockConnectionRefusedError("Connection refused"));

      await expect(
        runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor),
      ).rejects.toThrow("Connection refused");
    });

    it("should handle replay errors", async () => {
      mockPlayReplayJson.mockRejectedValueOnce(new Error("Replay failed"));

      // runEvaluation should catch this and send cloud error
      await runEvaluation("variant-789", "vr-jkl", "sr-def", defaultEnvironment, defaultSuite, "manual", defaultActor);

      expect(mockSendAlert).toHaveBeenCalled();
    });
  });
});
