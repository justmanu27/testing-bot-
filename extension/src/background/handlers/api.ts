/**
 * API and utility message handlers.
 * Handles evaluation submission, tab operations, and extension status checks.
 */
import Browser, { storage } from 'webextension-polyfill';
import { loadTab, waitForTabToLoad } from '../utils';
import { createEvaluation } from '../lib/evaluation';
import { countRunningTabs } from '../lib/playing';

/**
 * Handler for 'consoleLog' message.
 * Logs data to the background script console.
 */
export function handleConsoleLog(message: ConsoleLogMessage) {
    console.log('[bottest-ai]', message.data);
}

/**
 * Handler for 'loadTab' message from popup.
 * Opens a new tab where a test will be played.
 */
export async function handleLoadTab(message: LoadTabMessage) {
    const tab = await loadTab(message);
    return tab;
}

/**
 * Handler for 'sendEvaluation' message from content script.
 * Submits the result of a test to the backend.
 */
export async function handleSendEvaluation(message: SendEvaluationMessage) {
    createEvaluation(message.token, {
        variant_run_id: message.variant_run_id,
        replayed_elapsed_seconds:
            message.elapsedTime.reduce((sum: number, time: number) => sum + time, 0) / 1000, // convert total milliseconds to seconds
        replayed_elapsed_seconds_separated: message.elapsedTime.map(
            (time: number) => time / 1000,
        ), // convert each time from milliseconds to seconds
        html_blob: message.html_blob,
    });
    console.log('Sent evaluation for:', message.variant_run_id);
}

/**
 * Handler for 'focusRefocusTab' message from content script.
 * Focuses the sender tab.
 */
export async function handleFocusRefocusTab(sender?: chrome.runtime.MessageSender) {
    const senderTabId = sender?.tab?.id;
    if (senderTabId !== undefined) {
        // Focus the sender tab
        chrome.tabs.update(senderTabId, { active: true });
    }
}

/**
 * Handler for 'getMyTabId' message from content script.
 * Returns the tab ID to the requesting content script.
 */
export function handleGetMyTabId(
    sender?: chrome.runtime.MessageSender,
    sendResponse?: (response: unknown) => void,
) {
    sendResponse?.({ tabId: sender?.tab?.id });
    return sender?.tab?.id;
}

/**
 * Handler for external 'checkInstalled' message from web application.
 * Confirms the extension is installed.
 */
export function handleExternalCheckInstalled(sendResponse?: (response: unknown) => void) {
    sendResponse?.({ installed: true });
}

/**
 * Handler for external 'syncLocalStorage' message from web application.
 * Updates local storage with selected IDs.
 */
export async function handleExternalSyncLocalStorage(
    message: SyncLocalStorageMessage,
    sendResponse?: (response: unknown) => void,
) {
    // update local storage with ids
    storage.local.set({
        selectedBotId: message.botId,
        selectedSuiteId: message.suiteId,
        selectedEnvironmentId: message.environmentId,
    });
    sendResponse?.({ success: true });
}

/**
 * Handler for external 'getRunningTestsCount' message from web application.
 * Returns the count of currently running tests.
 */
export async function handleExternalGetRunningTestsCount(
    sendResponse?: (response: unknown) => void,
) {
    const runningTestsCount = await countRunningTabs();
    sendResponse?.({ runningTestsCount });
}

/**
 * Handler for external 'createTest' message from web application.
 * Opens a tab and starts recording a new test.
 */
export async function handleExternalCreateTest(
    message: CreateTestMessage,
    sendResponse?: (response: unknown) => void,
) {
    const { tab } = await loadTab({
        ...message,
        tabConfig: { active: true },
    });

    if (tab.id) {
        await waitForTabToLoad(tab.id);
        Browser.tabs
            .sendMessage(tab.id, {
                type: 'record',
                suiteId: message.suiteId,
            })
            .catch((error) => {
                console.error('Failed to send record message to tab:', error);
            });
        sendResponse?.({ success: true });
    } else {
        sendResponse?.({ success: false });
    }
}
