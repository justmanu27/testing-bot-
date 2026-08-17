/**
 * Local development script for testing puppeteer replay functionality.
 *
 * Usage:
 *   npm run dev -- <url> <replay_json_path>
 *
 * Example:
 *   npm run dev -- https://example.com/chatbot ./my_replay.json
 */

import "dotenv/config";
import { getConversationHTML, playReplayJson, waitTillHTMLRendered } from "./utils/utils.js";
import { initializeBrowser, createNewPage, closeBrowser, takeScreenshot } from "./utils/browser.js";
import { ReplayData, Suite } from "./types/index.js";
import fs from "fs";

// Path to local Chromium executable - update this to match your system
// Windows: "./node_modules/localChromium/chromium/win64-XXXXXX/chrome-win/chrome.exe"
// Mac: "./node_modules/localChromium/chromium/mac_arm-XXXXXX/chrome-mac/Chromium.app/Contents/MacOS/Chromium"
const LOCAL_CHROMIUM_PATH = process.env.CHROMIUM_PATH || "./node_modules/localChromium/chromium/chrome";

// Configuration - set via command line args or environment variables
const HEADLESS = process.env.HEADLESS === "true";

// Read command line parameters
const initialUrl = process.argv[2];
const replayPath = process.argv[3];

if (!initialUrl || !replayPath) {
  console.error("Usage: npm run dev -- <url> <replay_json_path>");
  console.error("Example: npm run dev -- https://example.com/chatbot ./my_replay.json");
  process.exit(1);
}

// Check that replay file exists
if (!fs.existsSync(replayPath)) {
  console.error(`Replay file not found: ${replayPath}`);
  process.exit(1);
}

const suite: Suite = {
  id: "local-test",
  name: "Local Test Suite",
  idle_timeout_seconds: 10,
  total_timeout_seconds: 60,
};

async function main(): Promise<void> {
  try {
    // Initialize browser
    await initializeBrowser(true, LOCAL_CHROMIUM_PATH, HEADLESS);
    console.log("Browser Initialized");

    // Create new page
    const page = await createNewPage();
    console.log("Page Created");

    // Go to initial URL
    await page.goto(initialUrl);
    console.log("Navigated to:", initialUrl);

    console.log("Waiting for page to load...");
    const startWait = Date.now();
    await waitTillHTMLRendered(page);
    const endWait = Date.now();
    console.log(`Page loaded in ${endWait - startWait}ms`);

    // Get replay json
    const replayRaw = fs.readFileSync(replayPath, "utf-8");
    const replayData = JSON.parse(replayRaw) as ReplayData;

    // Play replay json
    console.log("Starting replay...");
    const { elapsedWaitTime, successRate } = await playReplayJson(page, replayData, false, suite);
    console.log(`Replay completed: ${elapsedWaitTime}ms, ${successRate}% success`);

    // Wait for final results
    await waitTillHTMLRendered(page);

    // Print final conversation HTML
    const finalHTML = await getConversationHTML(page);
    console.log("\n=== Final Conversation HTML ===\n", finalHTML, "\n");

    // Take screenshot
    console.log("Taking screenshot...");
    const screenshotBuffer = await takeScreenshot(page);
    fs.writeFileSync("screenshot.png", screenshotBuffer);
    console.log("Screenshot saved to: screenshot.png");

    // Cleanup
    await page.close();
    await closeBrowser();
    console.log("Done!");
  } catch (error) {
    console.error("Error:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Unhandled error:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
