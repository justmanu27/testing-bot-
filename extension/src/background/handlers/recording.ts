/**
 * Recording-related message handlers.
 * Handles login recording and environment authentication replay.
 */
import Browser from 'webextension-polyfill';
import { loadTab, waitForTabToLoad } from '../utils';
import { createEnvironmentLogin } from '../lib/evaluation';
import { lastToken } from '../state';

/**
 * Opens a new tab and starts recording the login steps.
 */
export async function recordLogin(message: RecordLoginMessage) {
    const { tab } = await loadTab({
        ...message,
        tabConfig: { active: true },
    });

    if (tab.id) {
        await waitForTabToLoad(tab.id);
        Browser.tabs
            .sendMessage(tab.id, {
                type: 'recordLogin',
                initialURL: message.initialURL,
                environmentId: message.environmentId,
            })
            .catch((error) => {
                console.error('Failed to send recordLogin message to tab:', error);
            });
    }

    return tab;
}

/**
 * Handler for 'recordLogin' message from popup.
 * Opens a tab to record login steps for an environment.
 */
export async function handleRecordLogin(message: RecordLoginMessage) {
    const tab = await recordLogin(message);
    return tab;
}

/**
 * Handler for 'loginRecordingReady' message from content script.
 * Saves the recorded login steps to the backend.
 */
export async function handleLoginRecordingReady(message: LoginRecordingReadyMessage) {
    createEnvironmentLogin(lastToken, message.environmentId, message.recording);
}

/**
 * Handler for external 'recordLogin' message from web application.
 */
export async function handleExternalRecordLogin(
    message: RecordLoginMessage,
    sendResponse?: (response: unknown) => void,
) {
    const tab = await recordLogin(message);
    sendResponse?.({ success: !!tab });
}
