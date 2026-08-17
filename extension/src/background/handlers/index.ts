/**
 * Main message handlers index.
 * Re-exports all handlers and provides the main message dispatcher functions.
 */

// Re-export all handlers
export * from './recording';
export * from './playback';
export * from './api';

// Import handlers for internal use
import {
    handleRecordLogin,
    handleLoginRecordingReady,
    handleExternalRecordLogin,
} from './recording';
import {
    handlePlay,
    handlePlaySuite,
    handleStoppedPlaying,
    handleTestRunStopped,
    handleTestVariantRunStopped,
    handleRedirectedToLogin,
    handleLoginCompleted,
    handleExternalRunTest,
    handleExternalRunSuite,
    handleExternalStopTest,
    handleExternalTestLogin,
} from './playback';
import {
    handleConsoleLog,
    handleLoadTab,
    handleSendEvaluation,
    handleFocusRefocusTab,
    handleGetMyTabId,
    handleExternalCheckInstalled,
    handleExternalSyncLocalStorage,
    handleExternalGetRunningTestsCount,
    handleExternalCreateTest,
} from './api';

/**
 * Main handler for messages from popup/content scripts.
 */
export async function handleStandardMessage(
    message: RuntimeMessage,
    sender?: chrome.runtime.MessageSender,
    sendResponse?: (response: unknown) => void,
): Promise<unknown> {
    // Assign a unique ID to messages.
    if (!message.uid) {
        message.uid = new Date().getTime().toString(36) + '.' + Math.floor(Math.random() * 100);
    }

    if (message.type === 'consoleLog') {
        handleConsoleLog(message);
        return null;
    }

    if (message.type === 'loadTab') {
        const tab = await handleLoadTab(message);
        return tab;
    }

    if (message.type === 'recordLogin') {
        const tab = await handleRecordLogin(message);
        return tab;
    }

    if (message.type === 'loginRecordingReady') {
        await handleLoginRecordingReady(message);
        return null;
    }

    // Note: PlayMessage has 'variants' property while PlayContentMessage does not.
    if (message.type === 'play' && 'variants' in message) {
        await handlePlay(message);
        return null;
    }

    if (message.type === 'playSuite') {
        await handlePlaySuite(message);
        return null;
    }

    if (message.type === 'sendEvaluation') {
        await handleSendEvaluation(message);
        return null;
    }

    if (message.type === 'stoppedPlaying') {
        await handleStoppedPlaying(message, sender);
        return null;
    }

    if (message.type === 'testRunStopped') {
        await handleTestRunStopped(message);
        return null;
    }

    if (message.type === 'testVariantRunStopped') {
        await handleTestVariantRunStopped();
        return null;
    }

    if (message.type === 'focusRefocusTab') {
        await handleFocusRefocusTab(sender);
        return null;
    }

    if (message.type === 'getMyTabId') {
        return handleGetMyTabId(sender, sendResponse);
    }

    if (message.type === 'redirectedToLogin') {
        await handleRedirectedToLogin(sender, handleStandardMessage, handleExternalMessage);
        return null;
    }

    if (message.type === 'loginCompleted') {
        await handleLoginCompleted(message, sender, handleStandardMessage, handleExternalMessage);
        return null;
    }

    return null;
}

/**
 * Main handler for messages from web application (external).
 */
export async function handleExternalMessage(
    message: RuntimeMessage,
    _sender?: chrome.runtime.MessageSender,
    sendResponse?: (response: unknown) => void,
): Promise<unknown> {
    // Assign a unique ID to messages.
    if (!message.uid) {
        message.uid = new Date().getTime().toString(36) + '.' + Math.floor(Math.random() * 100);
    }

    if (message.type === 'checkInstalled') {
        handleExternalCheckInstalled(sendResponse);
        return null;
    }

    if (message.type === 'syncLocalStorage') {
        await handleExternalSyncLocalStorage(message, sendResponse);
        return null;
    }

    if (message.type === 'getRunningTestsCount') {
        await handleExternalGetRunningTestsCount(sendResponse);
        return null;
    }

    if (message.type === 'createTest') {
        await handleExternalCreateTest(message, sendResponse);
        return null;
    }

    if (message.type === 'runTest') {
        await handleExternalRunTest(message, sendResponse);
        return null;
    }

    if (message.type === 'runSuite') {
        await handleExternalRunSuite(message, sendResponse);
        return null;
    }

    if (message.type === 'stopTest') {
        await handleExternalStopTest(message, sendResponse);
        return null;
    }

    if (message.type === 'recordLogin') {
        await handleExternalRecordLogin(message, sendResponse);
        return null;
    }

    if (message.type === 'testLogin') {
        await handleExternalTestLogin(message, sendResponse);
        return null;
    }

    return null;
}
