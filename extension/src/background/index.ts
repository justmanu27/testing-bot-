/**
 * Background script entry point.
 * Sets up browser listeners and delegates message handling to specialized handlers.
 */
import Browser, { storage } from 'webextension-polyfill';
import { checkPlayQueue, RunningState } from './lib/playing';
import { handleStandardMessage, handleExternalMessage } from './handlers';
import { dictionaryMutex } from '../lib/mutex';

// ----- Tab Data Cleanup Utilities ----- //

/**
 * Clears tab-related data from local storage when a tab is closed.
 */
async function clearTabLocalData(tabId: number) {
    const statesDict = (await storage.local.get('bottest_tabsCurrentState'))
        ?.bottest_tabsCurrentState;
    if (statesDict && statesDict[tabId]) {
        delete statesDict[tabId];
        await storage.local.set({ bottest_tabsCurrentState: statesDict });
    }

    const playDataDict = (await storage.local.get('bottest_tabsLastPlayData'))
        ?.bottest_tabsLastPlayData;
    if (playDataDict && playDataDict[tabId]) {
        delete playDataDict[tabId];
        await storage.local.set({ bottest_tabsLastPlayData: playDataDict });
    }
}

// ----- Browser Listeners ----- //

/**
 * When installing the extension, initialize the tabs dictionary used to keep track of
 * tabs opened by the extension.
 */
Browser.runtime.onInstalled.addListener((install: Browser.Runtime.OnInstalledDetailsType) => {
    if (install.reason === 'install') {
        storage.local.set({ tabsDictionary: {} });
    }
});

/**
 * Listen for removed tabs, in case the user manually closes a tab where a test variant was running.
 * RFE: If the tab closed was for a login replay, we should: (a) Indicate to backend that the test(s)
 * that launched the login replay has stopped; and (b) Remove the corresponding ID from the
 * 'loginsLaunched' array.
 */
chrome.tabs.onRemoved.addListener((tabId: number) => {
    // Clear entries from dictionaries with tab states.
    clearTabLocalData(tabId);

    if (RunningState.isLoggingIn) {
        return;
    }

    // Wait some time, in case the tab was closed by a script, that haven't yet updated the tabs dictionary.
    setTimeout(async () => {
        // Use mutex to safely check and update the dictionary
        await dictionaryMutex.runExclusive(async () => {
            const { tabsDictionary } = await storage.local.get('tabsDictionary');

            // Check if the tab is still present on the dictionary (an indication that the tab was closed by the user).
            const variantTabId = Object.keys(tabsDictionary).find(
                (dictKey: string) => tabsDictionary[dictKey]?.id === tabId,
            );
            if (variantTabId && tabsDictionary[variantTabId]) {
                // Send message to backend to indicate that the variant's run was stopped.
                // For now, we skip this since it is causing issues we cannot figure out
                // if (lastToken) {
                //   const { variantId } = deconstructTabId(variantTabId);
                //   stopVariantRun(lastToken, variantId);
                // }

                // Remove tab from dictionary.
                delete tabsDictionary[variantTabId];
                await storage.local.set({ tabsDictionary });
            }
        });

        // Play next enqueued test (if any) - this has its own mutex
        await checkPlayQueue();
    }, 10_000);
});

// ----- Message Listeners ----- //

/**
 * Listen for messages from the popup/content scripts.
 */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-expect-error
Browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    return handleStandardMessage(message, sender, sendResponse);
});

/**
 * Listen for messages from web application (external).
 */
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
    return handleExternalMessage(message, sender, sendResponse);
});
