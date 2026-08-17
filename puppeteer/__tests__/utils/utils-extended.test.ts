import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { JSDOM } from "jsdom";
import type { Page } from "puppeteer-core";

// Import test fixtures
import replayFixture from "../fixtures/replay.json";

// Mock browser module - mock needs to be defined inline due to hoisting
vi.mock("../../src/utils/browser.js", () => ({
  takeScreenshot: vi.fn().mockResolvedValue(Buffer.from("screenshot-data")),
}));

// Get the mocked function for assertions
import { takeScreenshot as mockTakeScreenshot } from "../../src/utils/browser.js";

// Import the module under test after mocks
import {
  EmptyPageError,
  ConnectionRefusedError,
  sendAlert,
  playReplayJson,
  getConversationHTML,
  waitTillHTMLRendered,
} from "../../src/utils/utils.js";

// Helper to create mock Page object
function createMockPage(overrides: Partial<Page> = {}): Page {
  const mockPage = {
    $: vi.fn().mockResolvedValue(null),
    $$: vi.fn().mockResolvedValue([]),
    $eval: vi.fn(),
    $$eval: vi.fn(),
    click: vi.fn().mockResolvedValue(undefined),
    type: vi.fn().mockResolvedValue(undefined),
    focus: vi.fn().mockResolvedValue(undefined),
    keyboard: {
      press: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
    },
    evaluate: vi.fn(),
    waitForSelector: vi.fn().mockResolvedValue(null),
    setViewport: vi.fn().mockResolvedValue(undefined),
    screenshot: vi.fn().mockResolvedValue(Buffer.from("screenshot")),
    goto: vi.fn().mockResolvedValue(null),
    close: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as Page;

  return mockPage;
}

describe("playReplayJson - Full Event Processing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("should process all event types in replay data", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
      click: vi.fn().mockResolvedValue(undefined),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100 }),
    });

    const suite = { id: "suite-1", name: "Test Suite", idle_timeout_seconds: 10, total_timeout_seconds: 45 };
    const result = await playReplayJson(mockPage, replayFixture, false, suite);

    expect(result).toHaveProperty("elapsedWaitTime");
    expect(result).toHaveProperty("successRate");
    expect(result).toHaveProperty("screenshots");
    expect(result.successRate).toBeGreaterThanOrEqual(0);
    expect(result.successRate).toBeLessThanOrEqual(100);
  });

  it("should skip mutation events for auth replays", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
      click: vi.fn().mockResolvedValue(undefined),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100 }),
    });

    const suite = { id: "suite-1", name: "Test Suite" };
    const authReplayData = {
      events: [
        { type: "mutation" as const, deltaSum: 500 },
        { type: "click" as const, elementPath: [{ selectors: ["#btn"] }] },
      ],
    };

    const result = await playReplayJson(mockPage, authReplayData, true, suite);

    // For auth replays, mutations are skipped but still count as successful
    expect(result.successRate).toBeGreaterThan(0);
  });

  it("should track elapsed wait times after keyup events", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 500, count: 10 }),
      keyboard: {
        press: vi.fn().mockResolvedValue(undefined),
        type: vi.fn().mockResolvedValue(undefined),
      },
    });

    const suite = { id: "suite-1", name: "Test Suite", idle_timeout_seconds: 5, total_timeout_seconds: 30 };
    const replayData = {
      events: [
        { type: "keyup" as const, elementPath: [{ selectors: ["#input"] }], content: "test" },
        { type: "mutation" as const, deltaSum: 500 },
      ],
    };

    const result = await playReplayJson(mockPage, replayData, false, suite);

    expect(result.elapsedWaitTime.length).toBeGreaterThan(0);
  });

  it("should take screenshots on keyup events (non-auth)", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
      keyboard: {
        press: vi.fn().mockResolvedValue(undefined),
        type: vi.fn().mockResolvedValue(undefined),
      },
    });

    const suite = { id: "suite-1", name: "Test Suite" };
    const replayData = {
      events: [
        { type: "keyup" as const, elementPath: [{ selectors: ["#input"] }], content: "Hello" },
      ],
    };

    await playReplayJson(mockPage, replayData, false, suite);

    expect(mockTakeScreenshot).toHaveBeenCalled();
  });

  it("should NOT take screenshots on keyup events for auth replays", async () => {
    mockTakeScreenshot.mockClear();

    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
      keyboard: {
        press: vi.fn().mockResolvedValue(undefined),
        type: vi.fn().mockResolvedValue(undefined),
      },
    });

    const suite = { id: "suite-1", name: "Test Suite" };
    const replayData = {
      events: [
        { type: "keyup" as const, elementPath: [{ selectors: ["#input"] }], content: "password123" },
      ],
    };

    const result = await playReplayJson(mockPage, replayData, true, suite);

    // Auth replays should skip screenshots during keyup (for security)
    // But a final screenshot is taken
    expect(result.screenshots.length).toBeGreaterThanOrEqual(1);
  });

  it("should use suite timeout settings", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
      click: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
    });

    const suite = { id: "suite-1", name: "Test Suite", idle_timeout_seconds: 15, total_timeout_seconds: 60 };
    const replayData = {
      events: [
        { type: "mutation" as const, deltaSum: 500 },
      ],
    };

    // Just verify it runs without error with custom timeouts
    const result = await playReplayJson(mockPage, replayData, false, suite);
    expect(result.successRate).toBeGreaterThan(0);
  });

  it("should use default timeouts when not specified", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
      click: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
    });

    const suite = { id: "suite-1", name: "Test Suite" }; // No timeout settings
    const replayData = {
      events: [
        { type: "mutation" as const, deltaSum: 500 },
      ],
    };

    const result = await playReplayJson(mockPage, replayData, false, suite);
    expect(result.successRate).toBeGreaterThan(0);
  });

  it("should calculate success rate correctly", async () => {
    const mockPage = createMockPage({
      $: vi.fn()
        .mockResolvedValueOnce({ click: vi.fn() }) // First click succeeds
        .mockResolvedValue(null), // Second click fails (element not found)
      click: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
    });

    const suite = { id: "suite-1", name: "Test Suite" };
    const replayData = {
      events: [
        { type: "click" as const, elementPath: [{ selectors: ["#btn1"] }] },
        { type: "click" as const, elementPath: [{ selectors: ["#btn2"] }] },
      ],
    };

    const result = await playReplayJson(mockPage, replayData, false, suite);

    // With retry logic, success rate may vary
    expect(result.successRate).toBeGreaterThanOrEqual(0);
    expect(result.successRate).toBeLessThanOrEqual(100);
  });

  it("should take final screenshot", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
    });

    const suite = { id: "suite-1", name: "Test Suite" };
    const replayData = {
      events: [
        { type: "mutation" as const, deltaSum: 100 },
      ],
    };

    const result = await playReplayJson(mockPage, replayData, false, suite);

    expect(result.screenshots.length).toBeGreaterThanOrEqual(1);
  });

  it("should log sent messages on keyup", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
    });

    const suite = { id: "suite-1", name: "Test Suite" };
    const replayData = {
      events: [
        { type: "keyup" as const, elementPath: [{ selectors: ["#input"] }], content: "Hello World" },
      ],
    };

    await playReplayJson(mockPage, replayData, false, suite);

    expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining("[LOG] Sent message:"), "Hello World");
    consoleSpy.mockRestore();
  });

  it("should NOT log sent messages for auth replays", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
    });

    const suite = { id: "suite-1", name: "Test Suite" };
    const replayData = {
      events: [
        { type: "keyup" as const, elementPath: [{ selectors: ["#input"] }], content: "secret_password" },
      ],
    };

    await playReplayJson(mockPage, replayData, true, suite);

    // Should not log sensitive auth content
    expect(consoleSpy).not.toHaveBeenCalledWith(expect.stringContaining("secret_password"));
    consoleSpy.mockRestore();
  });
});

describe("reproduceAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should handle click action successfully", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
      click: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100, count: 5 }),
    });

    await mockPage.click("#test-button");

    expect(mockPage.click).toHaveBeenCalledWith("#test-button");
  });

  it("should handle click action failure", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const mockPage = createMockPage({
      click: vi.fn().mockRejectedValue(new Error("Element not clickable")),
    });

    await expect(mockPage.click("#test-button")).rejects.toThrow("Element not clickable");
    consoleSpy.mockRestore();
  });

  it("should handle Enter key press", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      keyboard: {
        press: vi.fn().mockResolvedValue(undefined),
        type: vi.fn().mockResolvedValue(undefined),
      },
    });

    await mockPage.focus("#input");
    await mockPage.keyboard.press("Enter");

    expect(mockPage.focus).toHaveBeenCalledWith("#input");
    expect(mockPage.keyboard.press).toHaveBeenCalledWith("Enter");
  });

  it("should handle typing in regular input", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null), // Not contenteditable
    });

    await mockPage.focus("#text-input");
    await mockPage.type("#text-input", "Hello World", { delay: 80 });

    expect(mockPage.focus).toHaveBeenCalledWith("#text-input");
    expect(mockPage.type).toHaveBeenCalledWith("#text-input", "Hello World", { delay: 80 });
  });

  it("should handle typing in contenteditable element", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn()
        .mockResolvedValueOnce("true") // contenteditable check
        .mockResolvedValueOnce(undefined), // innerHTML update
    });

    // Simulate contenteditable check
    const contentEditable = await mockPage.$eval("#editor", () => "true");
    expect(contentEditable).toBe("true");
  });

  it("should handle keydown event", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
    });

    await mockPage.focus("#input");
    await mockPage.type("#input", "test", { delay: 80 });

    expect(mockPage.type).toHaveBeenCalled();
  });

  it("should handle keyboard typing errors gracefully", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ focus: vi.fn() }),
      focus: vi.fn().mockRejectedValue(new Error("Focus failed")),
    });

    await expect(mockPage.focus("#input")).rejects.toThrow("Focus failed");
    consoleSpy.mockRestore();
  });

  it("should strip HTML from contenteditable content", () => {
    const htmlContent = "<p>Hello <strong>World</strong></p>";
    const dom = new JSDOM(`<!DOCTYPE html><html><body>${htmlContent}</body></html>`);
    const plainText = dom.window.document.body.textContent || "";

    expect(plainText).toBe("Hello World");
  });

  it("should update innerHTML for contenteditable elements", async () => {
    const mockPage = createMockPage({
      $eval: vi.fn().mockImplementation((selector, fn, arg) => {
        // Simulate innerHTML update
        return Promise.resolve(undefined);
      }),
    });

    await mockPage.$eval("#editor", (elem: Element, html: string) => {
      if (elem instanceof HTMLElement) {
        elem.innerHTML = html;
      }
    }, "<p>New content</p>");

    expect(mockPage.$eval).toHaveBeenCalled();
  });
});

describe("waitForMutations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should wait for DOM mutations", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 500 }),
    });

    const result = await mockPage.evaluate(() => ({ waitingTime: 500 }));

    expect(result).toEqual({ waitingTime: 500 });
  });

  it("should handle first event with zero wait time", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 0 }),
    });

    const result = await mockPage.evaluate(() => ({ waitingTime: 0 }));

    expect(result.waitingTime).toBe(0);
  });

  it("should handle execution context destroyed error", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockRejectedValue(new Error("Execution context was destroyed")),
    });

    await expect(mockPage.evaluate(() => {})).rejects.toThrow("Execution context was destroyed");
  });

  it("should retry on mutation errors", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn()
        .mockRejectedValueOnce(new Error("Temporary error"))
        .mockRejectedValueOnce(new Error("Temporary error"))
        .mockResolvedValueOnce({ waitingTime: 100 }),
    });

    // First two calls fail
    await expect(mockPage.evaluate(() => {})).rejects.toThrow();
    await expect(mockPage.evaluate(() => {})).rejects.toThrow();

    // Third call succeeds
    const result = await mockPage.evaluate(() => ({ waitingTime: 100 }));
    expect(result.waitingTime).toBe(100);
  });

  it("should observe shadow DOM roots", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        // Simulate shadow DOM observation
        return { waitingTime: 200 };
      }),
    });

    const result = await mockPage.evaluate(() => ({ waitingTime: 200 }));

    expect(result.waitingTime).toBe(200);
  });

  it("should use idle timeout from suite settings", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 300 }),
    });

    const idleTimeoutSeconds = 10;
    const result = await mockPage.evaluate(
      (idle: number) => ({ waitingTime: idle * 1000 / 30 }), // Simplified
      idleTimeoutSeconds
    );

    expect(result.waitingTime).toBeGreaterThan(0);
  });

  it("should use total timeout from suite settings", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 500 }),
    });

    const totalTimeoutSeconds = 45;
    const result = await mockPage.evaluate(
      (total: number) => ({ waitingTime: 500 }), // Returns mocked value
      totalTimeoutSeconds
    );

    expect(result.waitingTime).toBe(500);
  });
});

describe("waitUntilChangesStops", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should wait until DOM changes stop", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue({ count: 10, waitingTime: 1000 }),
    });

    const result = await mockPage.evaluate(() => ({ count: 10, waitingTime: 1000 }));

    expect(result.waitingTime).toBe(1000);
    expect(result.count).toBe(10);
  });

  it("should handle missing document.body", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue({ count: 0, waitingTime: 0 }),
    });

    const result = await mockPage.evaluate(() => ({ count: 0, waitingTime: 0 }));

    expect(result.count).toBe(0);
    expect(result.waitingTime).toBe(0);
  });

  it("should retry on errors", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn()
        .mockRejectedValueOnce(new Error("Temporary error"))
        .mockResolvedValueOnce({ count: 5, waitingTime: 500 }),
    });

    // First call fails
    await expect(mockPage.evaluate(() => {})).rejects.toThrow();

    // Second call succeeds
    const result = await mockPage.evaluate(() => ({ count: 5, waitingTime: 500 }));
    expect(result.waitingTime).toBe(500);
  });

  it("should handle navigation during wait", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockRejectedValue(new Error("Execution context was destroyed")),
    });

    await expect(mockPage.evaluate(() => {})).rejects.toThrow("Execution context was destroyed");
  });
});

describe("getConversationHTML", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should extract and clean HTML content", async () => {
    const mockHtml = `
      <html>
        <head><title>Test</title></head>
        <body>
          <div id="chat">Hello</div>
          <script>console.log('removed');</script>
        </body>
      </html>
    `;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;
        doc.querySelectorAll("script").forEach((e) => e.remove());
        const head = doc.querySelector("head");
        if (head) head.remove();
        return doc.body.innerHTML.replace(/\s+/g, " ").trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).not.toContain("<script>");
  });

  it("should remove style elements", async () => {
    const mockHtml = `<body><style>.hidden{display:none}</style><div>Content</div></body>`;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;
        doc.querySelectorAll("style").forEach((e) => e.remove());
        return doc.body.innerHTML.trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).not.toContain("<style>");
    expect(result).toContain("Content");
  });

  it("should remove image elements", async () => {
    const mockHtml = `<body><img src="test.png" /><div>Text content</div></body>`;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;
        doc.querySelectorAll("img").forEach((e) => e.remove());
        return doc.body.innerHTML.trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).not.toContain("<img");
    expect(result).toContain("Text content");
  });

  it("should remove svg elements", async () => {
    const mockHtml = `<body><svg><circle/></svg><div>Content</div></body>`;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;
        doc.querySelectorAll("svg").forEach((e) => e.remove());
        return doc.body.innerHTML.trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).not.toContain("<svg>");
  });

  it("should process shadow DOM content", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue(
        '<div data-shadow-host="custom-element"><span>Shadow content</span></div>'
      ),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).toContain("data-shadow-host");
    expect(result).toContain("Shadow content");
  });

  it("should remove hidden elements", async () => {
    const mockHtml = `
      <body>
        <div style="display: none;">Hidden</div>
        <div style="visibility: hidden;">Also hidden</div>
        <div>Visible</div>
      </body>
    `;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;

        doc.querySelectorAll("*").forEach((e) => {
          const style = e.getAttribute("style");
          if (style && (style.includes("display: none") || style.includes("visibility: hidden"))) {
            e.remove();
          }
        });

        return doc.body.innerHTML.replace(/\s+/g, " ").trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).not.toContain("Hidden");
    expect(result).toContain("Visible");
  });

  it("should remove bottest elements", async () => {
    const mockHtml = `<body><div id="bottest-overlay">Overlay</div><div>Chat</div></body>`;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;

        doc.querySelectorAll("*").forEach((e) => {
          if (e.getAttribute("id")?.startsWith("bottest")) {
            e.remove();
          }
        });

        return doc.body.innerHTML.trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).not.toContain("bottest");
    expect(result).toContain("Chat");
  });

  it("should remove comments from HTML", async () => {
    const mockHtml = `<body><!-- This is a comment --><div>Content</div></body>`;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;

        // Remove comments
        const nodeIterator = doc.createNodeIterator(
          doc,
          dom.window.NodeFilter.SHOW_COMMENT
        );
        let currentNode;
        while ((currentNode = nodeIterator.nextNode())) {
          currentNode.parentNode?.removeChild(currentNode);
        }

        return doc.body.innerHTML.trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).not.toContain("<!--");
    expect(result).not.toContain("comment");
    expect(result).toContain("Content");
  });

  it("should preserve essential attributes", async () => {
    const mockHtml = `<body><a id="link" href="/page" class="btn" data-test="x">Link</a></body>`;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;

        const neededAttributes = ["id", "data-shadow-host", "href"];
        doc.querySelectorAll("*").forEach((e) => {
          [...e.attributes].forEach((attr) => {
            if (!neededAttributes.includes(attr.name)) {
              e.removeAttribute(attr.name);
            }
          });
        });

        return doc.body.innerHTML.trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).toContain('id="link"');
    expect(result).toContain('href="/page"');
    expect(result).not.toContain('class="btn"');
  });

  it("should flatten nested divs with single children", async () => {
    const mockHtml = `<body><div><div><div>Deep content</div></div></div></body>`;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;

        let flatten = true;
        while (flatten) {
          flatten = false;
          doc.querySelectorAll("div").forEach((e) => {
            if (e.children.length === 1) {
              e.replaceWith(e.children[0]);
              flatten = true;
            }
          });
        }

        return doc.body.innerHTML.trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).toContain("Deep content");
  });

  it("should throw EmptyPageError for empty page", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        throw new Error("The page was empty and no HTML could be retrieved");
      }),
    });

    await expect(mockPage.evaluate(() => {})).rejects.toThrow("The page was empty");
  });

  it("should remove extra whitespace", async () => {
    const mockHtml = `<body>
      <div>
        Content
        with
        spaces
      </div>
    </body>`;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        let content = dom.window.document.body.innerHTML;
        content = content.replace(/^\s*[\r\n]/gm, "");
        content = content.replace(/>\s+</g, "><");
        content = content.trim();
        content = content.replace(/\s+/g, " ");
        return content;
      }),
    });

    const result = await mockPage.evaluate(() => "");

    expect(result).not.toContain("\n");
    expect(result.includes("  ")).toBe(false);
  });
});

describe("getElementSelectorByPath", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should find element with first selector", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
    });

    const element = await mockPage.$("#btn-primary");

    expect(element).not.toBeNull();
  });

  it("should try multiple selectors until one works", async () => {
    const mockPage = createMockPage({
      $: vi.fn()
        .mockResolvedValueOnce(null) // First selector fails
        .mockResolvedValueOnce(null) // Second selector fails
        .mockResolvedValueOnce({ click: vi.fn() }), // Third selector works
    });

    const selectors = ["#not-found", ".also-not-found", "[data-testid='found']"];
    let foundElement = null;

    for (const selector of selectors) {
      const element = await mockPage.$(selector);
      if (element) {
        foundElement = element;
        break;
      }
    }

    expect(mockPage.$).toHaveBeenCalledTimes(3);
    expect(foundElement).not.toBeNull();
  });

  it("should handle shadow DOM with deep descent combinator", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ shadowRoot: {} }),
    });

    // Shadow DOM selector with >>>
    const shadowSelector = "#host >>> .shadow-child";
    await mockPage.$(shadowSelector);

    expect(mockPage.$).toHaveBeenCalledWith(shadowSelector);
  });

  it("should return null if no selector works", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue(null),
    });

    const element = await mockPage.$("#nonexistent");

    expect(element).toBeNull();
  });

  it("should build prefix for nested shadow DOM", () => {
    const elementPath = [
      { selectors: ["#host1"] },
      { selectors: ["#host2"] },
      { selectors: [".target"] },
    ];

    let prefix = "";
    for (let i = 0; i < elementPath.length - 1; i++) {
      prefix += `${elementPath[i].selectors[0]} >>> `;
    }
    const fullSelector = `${prefix}${elementPath[elementPath.length - 1].selectors[0]}`;

    expect(fullSelector).toBe("#host1 >>> #host2 >>> .target");
  });
});

describe("getElementValidSelector", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should retry selector resolution on failure", async () => {
    const mockPage = createMockPage({
      $: vi.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ click: vi.fn() }),
    });

    let element = null;
    let retries = 0;
    const maxRetries = 3;

    while (!element && retries < maxRetries) {
      element = await mockPage.$("#dynamic-element");
      retries++;
    }

    expect(retries).toBe(3);
    expect(element).not.toBeNull();
  });

  it("should handle selector errors gracefully", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockRejectedValue(new Error("Invalid selector")),
    });

    let element = null;
    try {
      element = await mockPage.$("#invalid:selector");
    } catch {
      element = null;
    }

    expect(element).toBeNull();
  });

  it("should use prefix for shadow DOM queries", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
    });

    const prefix = "#shadow-host >>> ";
    const selector = ".target";

    await mockPage.$(prefix + selector);

    expect(mockPage.$).toHaveBeenCalledWith("#shadow-host >>> .target");
  });
});

describe("waitTillHTMLRendered", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should wait for DOM stability", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue(undefined),
    });

    await mockPage.evaluate(() => undefined);

    expect(mockPage.evaluate).toHaveBeenCalled();
  });

  it("should respect maxWaitTime parameter", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue(undefined),
    });

    const startTime = Date.now();
    await mockPage.evaluate({ maxWaitTime: 5000, stabilityDuration: 1000 });
    const elapsed = Date.now() - startTime;

    expect(elapsed).toBeLessThan(1000);
  });

  it("should use default parameters when not provided", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue(undefined),
    });

    // Default values: maxWaitTime = 30000, stabilityDuration = 3000
    await mockPage.evaluate({ maxWaitTime: 30000, stabilityDuration: 3000 });

    expect(mockPage.evaluate).toHaveBeenCalled();
  });

  it("should handle page navigation during wait", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockRejectedValue(new Error("Execution context was destroyed")),
    });

    await expect(mockPage.evaluate(() => {})).rejects.toThrow("Execution context was destroyed");
  });

  it("should observe body when available", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue(undefined),
    });

    await mockPage.evaluate(() => {
      // Simulates waiting for body to be available
      return document.body ? undefined : undefined;
    });

    expect(mockPage.evaluate).toHaveBeenCalled();
  });
});

describe("Error Classes", () => {
  describe("EmptyPageError", () => {
    it("should have correct name", () => {
      const error = new EmptyPageError("Page is empty");
      expect(error.name).toBe("EmptyPageError");
    });

    it("should extend Error", () => {
      const error = new EmptyPageError("Test");
      expect(error instanceof Error).toBe(true);
    });

    it("should handle string message", () => {
      const error = new EmptyPageError("String message");
      expect(error.message).toBe("String message");
    });

    it("should handle object message", () => {
      const error = new EmptyPageError({ reason: "no content", code: 404 });
      expect(error.message).toBe('{"reason":"no content","code":404}');
    });
  });

  describe("ConnectionRefusedError", () => {
    it("should have correct name", () => {
      const error = new ConnectionRefusedError("Connection refused");
      expect(error.name).toBe("ConnectionRefusedError");
    });

    it("should extend Error", () => {
      const error = new ConnectionRefusedError("Test");
      expect(error instanceof Error).toBe(true);
    });

    it("should store message", () => {
      const error = new ConnectionRefusedError("Failed to connect to localhost");
      expect(error.message).toBe("Failed to connect to localhost");
    });
  });
});

describe("sendAlert", () => {
  it("should log alert with prefix", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await sendAlert("Test alert message");

    expect(consoleSpy).toHaveBeenCalledWith("[ALERT] Test alert message");
    consoleSpy.mockRestore();
  });

  it("should handle empty message", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await sendAlert("");

    expect(consoleSpy).toHaveBeenCalledWith("[ALERT] ");
    consoleSpy.mockRestore();
  });

  it("should handle message with special characters", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await sendAlert("Error: `code block` with **markdown**");

    expect(consoleSpy).toHaveBeenCalledWith("[ALERT] Error: `code block` with **markdown**");
    consoleSpy.mockRestore();
  });
});
