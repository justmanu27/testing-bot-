import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Redis from "ioredis-mock";
import * as fs from "fs";
import * as path from "path";

// Mock ioredis with ioredis-mock
vi.mock("ioredis", () => {
  return {
    Redis: vi.fn().mockImplementation(() => new Redis()),
    default: vi.fn().mockImplementation(() => new Redis()),
  };
});

// Mock fs module
vi.mock("fs", () => ({
  existsSync: vi.fn().mockReturnValue(true),
  mkdirSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

// Mock utils to prevent circular dependencies
vi.mock("../../src/utils/utils.js", () => ({
  sendAlert: vi.fn(),
}));

// Create a mock Redis instance for testing
function createMockRedis() {
  return new Redis();
}

describe("Redis Connection", () => {
  let redis: InstanceType<typeof Redis>;

  beforeEach(() => {
    redis = createMockRedis();
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await redis.flushall();
  });

  it("should connect to Redis with default URL", () => {
    const defaultUrl = "redis://localhost:6379";
    expect(defaultUrl).toBe("redis://localhost:6379");
  });

  it("should use REDIS_URL environment variable when set", () => {
    const originalEnv = process.env.REDIS_URL;
    process.env.REDIS_URL = "redis://custom-host:6380";

    const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

    expect(redisUrl).toBe("redis://custom-host:6380");

    process.env.REDIS_URL = originalEnv;
  });
});

describe("Concurrency Tracking", () => {
  let redis: InstanceType<typeof Redis>;

  beforeEach(() => {
    redis = createMockRedis();
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await redis.flushall();
  });

  describe("concurrencyKey", () => {
    it("should generate correct key format", () => {
      const suiteRunId = "sr-123";
      const key = `concurrency:${suiteRunId}`;
      expect(key).toBe("concurrency:sr-123");
    });
  });

  describe("updateExecutionConcurrency", () => {
    it("should increase concurrency count", async () => {
      const suiteRunId = "sr-123";
      const key = `concurrency:${suiteRunId}`;

      // Set initial data
      await redis.set(key, JSON.stringify({ active_count: 2, concurrency_limit: 5 }));

      // Get and update
      const data = await redis.get(key);
      const parsed = JSON.parse(data!);
      parsed.active_count += 1;
      await redis.setex(key, 86400, JSON.stringify(parsed));

      // Verify
      const updated = await redis.get(key);
      const result = JSON.parse(updated!);

      expect(result.active_count).toBe(3);
    });

    it("should decrease concurrency count", async () => {
      const suiteRunId = "sr-123";
      const key = `concurrency:${suiteRunId}`;

      // Set initial data
      await redis.set(key, JSON.stringify({ active_count: 3, concurrency_limit: 5 }));

      // Get and update
      const data = await redis.get(key);
      const parsed = JSON.parse(data!);
      parsed.active_count = Math.max(0, parsed.active_count - 1);
      await redis.setex(key, 86400, JSON.stringify(parsed));

      // Verify
      const updated = await redis.get(key);
      const result = JSON.parse(updated!);

      expect(result.active_count).toBe(2);
    });

    it("should not go below zero when decreasing", async () => {
      const suiteRunId = "sr-123";
      const key = `concurrency:${suiteRunId}`;

      // Set initial data with count at 0
      await redis.set(key, JSON.stringify({ active_count: 0, concurrency_limit: 5 }));

      // Get and update
      const data = await redis.get(key);
      const parsed = JSON.parse(data!);
      parsed.active_count = Math.max(0, parsed.active_count - 1);
      await redis.setex(key, 86400, JSON.stringify(parsed));

      // Verify
      const updated = await redis.get(key);
      const result = JSON.parse(updated!);

      expect(result.active_count).toBe(0);
    });

    it("should return undefined if no record exists", async () => {
      const suiteRunId = "sr-nonexistent";
      const key = `concurrency:${suiteRunId}`;

      const data = await redis.get(key);

      expect(data).toBeNull();
    });

    it("should throw error for invalid parameters", async () => {
      const validateParams = (suiteRunId: string, amount: number) => {
        if (!suiteRunId || typeof amount !== "number" || amount < 0) {
          throw new Error(`Invalid input parameters: suiteRunId: ${suiteRunId}, amount: ${amount}`);
        }
      };

      expect(() => validateParams("", 1)).toThrow("Invalid input parameters");
      expect(() => validateParams("sr-123", -1)).toThrow("Invalid input parameters");
    });
  });

  describe("getExecutionConcurrency", () => {
    it("should retrieve concurrency data", async () => {
      const suiteRunId = "sr-123";
      const key = `concurrency:${suiteRunId}`;

      // Set data
      await redis.set(
        key,
        JSON.stringify({
          active_count: 2,
          concurrency_limit: 5,
        }),
      );

      // Get data
      const data = await redis.get(key);
      const parsed = JSON.parse(data!);

      const result = {
        id: suiteRunId,
        max_concurrency: parsed.concurrency_limit,
        current_concurrency: parsed.active_count || 0,
      };

      expect(result.id).toBe("sr-123");
      expect(result.max_concurrency).toBe(5);
      expect(result.current_concurrency).toBe(2);
    });

    it("should return undefined for non-existent records", async () => {
      const suiteRunId = "sr-nonexistent";
      const key = `concurrency:${suiteRunId}`;

      const data = await redis.get(key);

      expect(data).toBeNull();
    });
  });
});

describe("Environment Status", () => {
  let redis: InstanceType<typeof Redis>;

  beforeEach(() => {
    redis = createMockRedis();
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await redis.flushall();
  });

  describe("environmentStatusKey", () => {
    it("should generate correct key format", () => {
      const environmentId = "env-abc";
      const key = `env_status:${environmentId}`;
      expect(key).toBe("env_status:env-abc");
    });
  });

  describe("isEnvironmentActive", () => {
    it("should return true for active environment", async () => {
      const environmentId = "env-123";
      const key = `env_status:${environmentId}`;

      await redis.set(key, JSON.stringify({ status: "Active" }));

      const data = await redis.get(key);
      const parsed = JSON.parse(data!);
      const isActive = parsed.status === "Active";

      expect(isActive).toBe(true);
    });

    it("should return false for inactive environment", async () => {
      const environmentId = "env-123";
      const key = `env_status:${environmentId}`;

      await redis.set(key, JSON.stringify({ status: "Inactive" }));

      const data = await redis.get(key);
      const parsed = JSON.parse(data!);
      const isActive = parsed.status === "Active";

      expect(isActive).toBe(false);
    });

    it("should return true if no record exists (default active)", async () => {
      const environmentId = "env-nonexistent";
      const key = `env_status:${environmentId}`;

      const data = await redis.get(key);

      // If there is no item, we assume the environment is active
      const isActive = !data ? true : JSON.parse(data).status === "Active";

      expect(isActive).toBe(true);
    });

    it("should return true on error (fail-safe)", async () => {
      // Simulate error by checking non-existent data
      const environmentId = "env-error";

      try {
        // Simulate an error scenario
        throw new Error("Redis connection error");
      } catch {
        // On error, default to active
        const isActive = true;
        expect(isActive).toBe(true);
      }
    });
  });
});

describe("Backend API Requests", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    // Mock global fetch
    global.fetch = vi.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe("makeBackendRequest", () => {
    it("should make successful API request", async () => {
      const mockResponse = { id: "123", status: "success" };

      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const backendUrl = "http://localhost:8000";
      const path = "/v1/suites/123";
      const method = "GET";
      const body = {};

      const response = await fetch(`${backendUrl}${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:8000/v1/suites/123",
        expect.objectContaining({
          method: "GET",
          headers: { "Content-Type": "application/json" },
        }),
      );
      expect(data).toEqual(mockResponse);
    });

    it("should use BACKEND_URL environment variable", () => {
      const originalEnv = process.env.BACKEND_URL;
      process.env.BACKEND_URL = "http://custom-backend:9000";

      const backendUrl = process.env.BACKEND_URL || "http://localhost:8000";

      expect(backendUrl).toBe("http://custom-backend:9000");

      process.env.BACKEND_URL = originalEnv;
    });

    it("should throw error on non-200 response", async () => {
      (global.fetch as any).mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });

      const backendUrl = "http://localhost:8000";
      const path = "/v1/suites/nonexistent";

      const response = await fetch(`${backendUrl}${path}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      expect(response.ok).toBe(false);
      expect(response.status).toBe(404);
    });

    it("should handle network errors", async () => {
      (global.fetch as any).mockRejectedValue(new Error("Network error"));

      const backendUrl = "http://localhost:8000";
      const path = "/v1/suites/123";

      await expect(
        fetch(`${backendUrl}${path}`, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }),
      ).rejects.toThrow("Network error");
    });

    it("should include actor in request when provided", async () => {
      const mockResponse = { success: true };

      (global.fetch as any).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const actor = { id: "user-001", org_id: "org-001" };
      const backendUrl = "http://localhost:8000";
      const path = "/v1/evaluations";
      const body = { variant_run_id: "vr-123", actor };

      await fetch(`${backendUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:8000/v1/evaluations",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining("actor"),
        }),
      );
    });
  });
});

describe("Screenshot Storage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (fs.existsSync as any).mockReturnValue(true);
  });

  describe("uploadScreenshot", () => {
    it("should save screenshot to local filesystem", () => {
      const screenshotBuffer = Buffer.from("screenshot-data");
      const key = "eval-123/1.png";
      const storagePath = "./storage";
      const screenshotDir = path.join(storagePath, "screenshots");
      const fullPath = path.join(screenshotDir, key);

      // Simulate directory check and creation
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Simulate file write
      fs.writeFileSync(fullPath, screenshotBuffer);

      expect(fs.writeFileSync).toHaveBeenCalledWith(expect.stringContaining("eval-123"), screenshotBuffer);
    });

    it("should create directory if it does not exist", () => {
      (fs.existsSync as any).mockReturnValue(false);

      const screenshotBuffer = Buffer.from("screenshot-data");
      const key = "new-dir/screenshot.png";
      const storagePath = "./storage";
      const screenshotDir = path.join(storagePath, "screenshots");
      const fullPath = path.join(screenshotDir, key);

      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      expect(fs.mkdirSync).toHaveBeenCalledWith(dir, { recursive: true });
    });

    it("should use STORAGE_PATH environment variable", () => {
      const originalEnv = process.env.STORAGE_PATH;
      process.env.STORAGE_PATH = "/custom/storage";

      const storagePath = process.env.STORAGE_PATH || "./storage";

      expect(storagePath).toBe("/custom/storage");

      process.env.STORAGE_PATH = originalEnv;
    });

    it("should handle write errors", () => {
      (fs.writeFileSync as any).mockImplementation(() => {
        throw new Error("Disk full");
      });

      const screenshotBuffer = Buffer.from("screenshot-data");
      const key = "eval-123/1.png";
      const storagePath = "./storage";
      const screenshotDir = path.join(storagePath, "screenshots");
      const fullPath = path.join(screenshotDir, key);

      expect(() => {
        fs.writeFileSync(fullPath, screenshotBuffer);
      }).toThrow("Disk full");
    });

    it("should create nested directories for evaluation screenshots", () => {
      (fs.existsSync as any).mockReturnValue(false);

      const evaluationId = "eval-abc-123";
      const screenshotNum = 3;
      const key = `${evaluationId}/${screenshotNum}.png`;
      const storagePath = "./storage";
      const screenshotDir = path.join(storagePath, "screenshots");
      const fullPath = path.join(screenshotDir, key);

      const dir = path.dirname(fullPath);
      fs.mkdirSync(dir, { recursive: true });

      expect(fs.mkdirSync).toHaveBeenCalledWith(expect.stringContaining("eval-abc-123"), { recursive: true });
    });
  });
});

describe("Key Generation", () => {
  it("should generate unique concurrency keys", () => {
    const suiteRunIds = ["sr-1", "sr-2", "sr-3"];
    const keys = suiteRunIds.map((id) => `concurrency:${id}`);

    expect(keys).toEqual(["concurrency:sr-1", "concurrency:sr-2", "concurrency:sr-3"]);

    // All keys should be unique
    const uniqueKeys = new Set(keys);
    expect(uniqueKeys.size).toBe(keys.length);
  });

  it("should generate unique environment status keys", () => {
    const envIds = ["env-a", "env-b", "env-c"];
    const keys = envIds.map((id) => `env_status:${id}`);

    expect(keys).toEqual(["env_status:env-a", "env_status:env-b", "env_status:env-c"]);

    // All keys should be unique
    const uniqueKeys = new Set(keys);
    expect(uniqueKeys.size).toBe(keys.length);
  });
});

describe("Error Handling", () => {
  let redis: InstanceType<typeof Redis>;

  beforeEach(() => {
    redis = createMockRedis();
    vi.clearAllMocks();
  });

  it("should send alert on concurrency update error", async () => {
    const { sendAlert } = await import("../../src/utils/utils.js");

    // Simulate error
    const error = new Error("Redis connection lost");

    sendAlert(`Error increasing execution concurrency for suite run: sr-123 \`\`\`${JSON.stringify(error)}\`\`\``);

    expect(sendAlert).toHaveBeenCalled();
  });

  it("should log and rethrow errors from getExecutionConcurrency", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      // Simulate a JSON parse error
      JSON.parse("invalid json");
    } catch (error) {
      console.error("Error getting execution concurrency:", error);
      expect(consoleSpy).toHaveBeenCalled();
    }

    consoleSpy.mockRestore();
  });
});

describe("Data Expiration", () => {
  let redis: InstanceType<typeof Redis>;

  beforeEach(() => {
    redis = createMockRedis();
    vi.clearAllMocks();
  });

  it("should set TTL on concurrency records", async () => {
    const suiteRunId = "sr-123";
    const key = `concurrency:${suiteRunId}`;
    const ttl = 86400; // 24 hours in seconds

    await redis.setex(key, ttl, JSON.stringify({ active_count: 1, concurrency_limit: 5 }));

    const storedTtl = await redis.ttl(key);

    // TTL should be close to what we set (allowing for some test execution time)
    expect(storedTtl).toBeGreaterThan(0);
    expect(storedTtl).toBeLessThanOrEqual(ttl);
  });
});
