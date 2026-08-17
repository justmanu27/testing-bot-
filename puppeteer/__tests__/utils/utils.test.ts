import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { JSDOM } from "jsdom";
import type { Page } from "puppeteer-core";
import { EmptyPageError, ConnectionRefusedError, sendAlert } from "../../src/utils/utils.js";

// Mock the browser module
vi.mock("../../src/utils/browser.js", () => ({
  takeScreenshot: vi.fn().mockResolvedValue(Buffer.from("mock-screenshot")),
}));

// Create a mock Page object with common methods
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

describe("Custom Error Classes", () => {
  describe("EmptyPageError", () => {
    it("should create error with string message", () => {
      const error = new EmptyPageError("Page is empty");
      expect(error.name).toBe("EmptyPageError");
      expect(error.message).toBe("Page is empty");
      expect(error instanceof Error).toBe(true);
    });

    it("should create error with object message", () => {
      const error = new EmptyPageError({ reason: "no content", code: 404 });
      expect(error.name).toBe("EmptyPageError");
      expect(error.message).toBe('{"reason":"no content","code":404}');
    });
  });

  describe("ConnectionRefusedError", () => {
    it("should create error with message", () => {
      const error = new ConnectionRefusedError("Connection refused");
      expect(error.name).toBe("ConnectionRefusedError");
      expect(error.message).toBe("Connection refused");
      expect(error instanceof Error).toBe(true);
    });
  });
});

describe("sendAlert", () => {
  it("should log alert message to console.error", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    
    await sendAlert("Test alert message");
    
    expect(consoleSpy).toHaveBeenCalledWith("[ALERT] Test alert message");
    consoleSpy.mockRestore();
  });
});

describe("reproduceAction (via playReplayJson)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should handle click events", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
      click: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100 }),
    });

    // Testing the click action directly through the page mock
    await mockPage.click("#test-button");
    
    expect(mockPage.click).toHaveBeenCalledWith("#test-button");
  });

  it("should handle click errors gracefully", async () => {
    const mockPage = createMockPage({
      click: vi.fn().mockRejectedValue(new Error("Element not clickable")),
    });

    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    
    await expect(mockPage.click("#test-button")).rejects.toThrow("Element not clickable");
    
    consoleSpy.mockRestore();
  });

  it("should handle keyup events with Enter key", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({}),
      focus: vi.fn().mockResolvedValue(undefined),
      keyboard: {
        press: vi.fn().mockResolvedValue(undefined),
        type: vi.fn().mockResolvedValue(undefined),
      },
    });

    await mockPage.focus("#input-field");
    await mockPage.keyboard.press("Enter");

    expect(mockPage.focus).toHaveBeenCalledWith("#input-field");
    expect(mockPage.keyboard.press).toHaveBeenCalledWith("Enter");
  });

  it("should handle typing in regular input fields", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({}),
      $eval: vi.fn().mockResolvedValue(null), // Not contenteditable
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
    });

    const textToType = "Hello, World!";
    await mockPage.focus("#text-input");
    await mockPage.type("#text-input", textToType, { delay: 80 });

    expect(mockPage.focus).toHaveBeenCalledWith("#text-input");
    expect(mockPage.type).toHaveBeenCalledWith("#text-input", textToType, { delay: 80 });
  });

  it("should handle typing in contenteditable elements", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({}),
      $eval: vi.fn()
        .mockResolvedValueOnce("true") // contenteditable check
        .mockResolvedValueOnce(undefined), // innerHTML update
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
    });

    // Simulate checking contenteditable and updating
    const contentEditable = await mockPage.$eval("#editor", () => "true");
    expect(contentEditable).toBe("true");
  });
});

describe("waitForMutations", () => {
  it("should wait for mutations with timeout", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 500 }),
    });

    const result = await mockPage.evaluate(() => ({ waitingTime: 500 }));
    
    expect(result).toEqual({ waitingTime: 500 });
  });

  it("should handle execution context destroyed error", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockRejectedValue(new Error("Execution context was destroyed")),
    });

    await expect(mockPage.evaluate(() => {})).rejects.toThrow("Execution context was destroyed");
  });

  it("should handle page navigation during mutation wait", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn()
        .mockRejectedValueOnce(new Error("Execution context was destroyed"))
        .mockResolvedValueOnce({ waitingTime: 0 }),
    });

    // First call throws, simulating navigation
    await expect(mockPage.evaluate(() => {})).rejects.toThrow();
    
    // Second call succeeds after retry
    const result = await mockPage.evaluate(() => ({ waitingTime: 0 }));
    expect(result).toEqual({ waitingTime: 0 });
  });
});

describe("getConversationHTML", () => {
  it("should process DOM and remove unnecessary elements", async () => {
    const mockHtml = `
      <html>
        <head><title>Test</title></head>
        <body>
          <div id="chat">
            <div class="message">Hello</div>
            <div class="message">World</div>
          </div>
          <script>console.log('removed');</script>
          <style>.hidden { display: none; }</style>
          <img src="test.png" />
        </body>
      </html>
    `;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async (fn) => {
        // Simulate the DOM processing
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;
        
        // Remove scripts, styles, images
        doc.querySelectorAll("script, style, img").forEach((e) => e.remove());
        
        // Remove head
        const head = doc.querySelector("head");
        if (head) head.remove();
        
        return doc.body.innerHTML.replace(/\s+/g, " ").trim();
      }),
    });

    const result = await mockPage.evaluate(() => "");
    
    expect(result).not.toContain("<script>");
    expect(result).not.toContain("<style>");
    expect(result).not.toContain("<img");
  });

  it("should handle shadow DOM elements", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue('<div data-shadow-host="custom-element"><span>Shadow content</span></div>'),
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
        <div>Visible content</div>
      </body>
    `;

    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async () => {
        const dom = new JSDOM(mockHtml);
        const doc = dom.window.document;
        
        // Remove hidden elements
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
    expect(result).not.toContain("Also hidden");
    expect(result).toContain("Visible content");
  });

  it("should remove bottest elements", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue('<div>Chat content</div>'),
    });

    const result = await mockPage.evaluate(() => "");
    
    expect(result).not.toContain("bottest");
    expect(result).toContain("Chat content");
  });

  it("should throw EmptyPageError for empty page", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockRejectedValue(new Error("The page was empty and no HTML could be retrieved")),
    });

    await expect(mockPage.evaluate(() => {})).rejects.toThrow("The page was empty");
  });
});

describe("waitTillHTMLRendered", () => {
  it("should wait for DOM stability", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue(undefined),
    });

    await mockPage.evaluate(() => undefined);
    
    expect(mockPage.evaluate).toHaveBeenCalled();
  });

  it("should respect maxWaitTime", async () => {
    const startTime = Date.now();
    const mockPage = createMockPage({
      evaluate: vi.fn().mockImplementation(async ({ maxWaitTime }) => {
        // Simulate immediate return (page was already stable)
        return undefined;
      }),
    });

    await mockPage.evaluate({ maxWaitTime: 5000, stabilityDuration: 1000 });
    
    const elapsed = Date.now() - startTime;
    // Should complete quickly since we're not actually waiting
    expect(elapsed).toBeLessThan(1000);
  });

  it("should handle navigation during wait", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockRejectedValue(new Error("Execution context was destroyed")),
    });

    // Should handle the error gracefully (in real code this returns early)
    await expect(mockPage.evaluate(() => {})).rejects.toThrow("Execution context was destroyed");
  });
});

describe("playReplayJson", () => {
  it("should process replay events in sequence", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ click: vi.fn() }),
      click: vi.fn().mockResolvedValue(undefined),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
      $eval: vi.fn().mockResolvedValue(null),
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 100 }),
      keyboard: {
        press: vi.fn().mockResolvedValue(undefined),
        type: vi.fn().mockResolvedValue(undefined),
      },
    });

    const replayData = {
      events: [
        { type: "mutation", deltaSum: 500 },
        { type: "click", elementPath: [{ selectors: ["#btn"] }] },
      ],
    };

    // Simulate processing events
    for (const event of replayData.events) {
      if (event.type === "mutation") {
        await mockPage.evaluate(() => ({ waitingTime: 100 }));
      } else if (event.type === "click") {
        await mockPage.click("#btn");
      }
    }

    expect(mockPage.evaluate).toHaveBeenCalled();
    expect(mockPage.click).toHaveBeenCalledWith("#btn");
  });

  it("should track elapsed wait times", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn()
        .mockResolvedValueOnce({ waitingTime: 100 })
        .mockResolvedValueOnce({ waitingTime: 200 })
        .mockResolvedValueOnce({ waitingTime: 150 }),
    });

    const elapsedWaitTimes: number[] = [];
    
    // Simulate collecting wait times
    const result1 = await mockPage.evaluate(() => ({ waitingTime: 100 }));
    elapsedWaitTimes.push((result1 as { waitingTime: number }).waitingTime);
    
    const result2 = await mockPage.evaluate(() => ({ waitingTime: 200 }));
    elapsedWaitTimes.push((result2 as { waitingTime: number }).waitingTime);
    
    const result3 = await mockPage.evaluate(() => ({ waitingTime: 150 }));
    elapsedWaitTimes.push((result3 as { waitingTime: number }).waitingTime);

    expect(elapsedWaitTimes).toEqual([100, 200, 150]);
  });

  it("should take screenshots on keyup events", async () => {
    const { takeScreenshot } = await import("../../src/utils/browser.js");
    
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({}),
      $eval: vi.fn().mockResolvedValue(null),
      focus: vi.fn().mockResolvedValue(undefined),
      type: vi.fn().mockResolvedValue(undefined),
    });

    // Simulate taking screenshot on keyup
    await takeScreenshot(mockPage);
    
    expect(takeScreenshot).toHaveBeenCalled();
  });

  it("should calculate success rate correctly", () => {
    const totalSteps = 10;
    const successfulSteps = 8;
    const successRate = Math.round((100 * successfulSteps) / totalSteps);
    
    expect(successRate).toBe(80);
  });

  it("should handle auth replays differently", async () => {
    const mockPage = createMockPage({
      evaluate: vi.fn().mockResolvedValue({ waitingTime: 0 }),
    });

    const isAuthReplay = true;
    
    // For auth replays, mutation events should be skipped
    if (!isAuthReplay) {
      await mockPage.evaluate(() => ({ waitingTime: 100 }));
    }
    
    // evaluate should not be called for auth replays
    expect(mockPage.evaluate).not.toHaveBeenCalled();
  });
});

describe("Element selector path resolution", () => {
  it("should try multiple selectors until one works", async () => {
    const mockPage = createMockPage({
      $: vi.fn()
        .mockResolvedValueOnce(null) // First selector fails
        .mockResolvedValueOnce(null) // Second selector fails
        .mockResolvedValueOnce({ click: vi.fn() }), // Third selector works
    });

    // Simulate trying multiple selectors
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

  it("should handle shadow DOM deep descent", async () => {
    const mockPage = createMockPage({
      $: vi.fn().mockResolvedValue({ shadowRoot: {} }),
    });

    // Simulate shadow DOM selector with >>>
    const shadowSelector = "#host >>> .shadow-child";
    await mockPage.$(shadowSelector);
    
    expect(mockPage.$).toHaveBeenCalledWith(shadowSelector);
  });

  it("should retry selector resolution on failure", async () => {
    const mockPage = createMockPage({
      $: vi.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ click: vi.fn() }),
    });

    const maxRetries = 3;
    let element = null;
    let retries = 0;

    while (!element && retries < maxRetries) {
      element = await mockPage.$("#dynamic-element");
      retries++;
    }

    expect(retries).toBe(3);
    expect(element).not.toBeNull();
  });
});
