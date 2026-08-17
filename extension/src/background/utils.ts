import Browser, { storage } from 'webextension-polyfill';

import { generateTabId } from '../utils';
import { dictionaryMutex } from '../lib/mutex';

// ----- Tab utilities ----- //

/**
 * Opens a new tab in the browser, and returns a reference to it.
 */
export function createNewTab(url: string, config = {}) {
    return Browser.tabs.create({ url, ...config });
}

interface LoadTabParams {
    initialURL: string;
    tabConfig?: Browser.Tabs.CreateCreatePropertiesType;
    variantId?: string;
    iteration?: number;
    windowId?: number;
}

/**
 * Opens a new tab, and updates the tab dictionary.
 */
export async function loadTab(message: LoadTabParams) {
    const url = message.initialURL.startsWith('http')
        ? message.initialURL
        : `http://${message.initialURL}`;

    // Check if there is already a tab opened on the window, or open a new tab if not.
    let tab: Browser.Tabs.Tab | null = null;

    if (!!message.windowId) {
        try {
            const windowTabs = await Browser.tabs.query({ windowId: message.windowId });
            const firstTab = windowTabs?.[0];
            if (firstTab?.url === '' || firstTab?.url === 'chrome://newtab/') {
                await Browser.tabs.update(firstTab.id, {
                    url: 'about:blank',
                });
            }
        } catch (err) {
            console.error(err);
        }
    }

    if (!tab) {
        let config = { ...message.tabConfig };
        if (!!message.windowId) {
            config.windowId = message.windowId;
        }
        tab = await createNewTab(url, config);
    }

    // Add tab to dictionary that keeps track of tabs opened by the extension.
    // Use mutex to prevent race conditions when multiple tabs are created concurrently
    let variantTabId = null;
    if (message.variantId) {
        await dictionaryMutex.runExclusive(async () => {
            const { tabsDictionary } = await storage.local.get('tabsDictionary');
            variantTabId = generateTabId(message.variantId!, message.iteration ?? 1);
            const newTabDictionary = { ...tabsDictionary, [variantTabId]: tab };
            await storage.local.set({ tabsDictionary: newTabDictionary });
        });
    }

    return { tab, variantTabId };
}

/**
 * Returns a promise that resolves when a tab finish loading.
 */
export function waitForTabToLoad(tabId: number): Promise<boolean> {
    return new Promise((resolve, reject) => {
        // Check if the tab exists.
        chrome.tabs.get(tabId, (tab) => {
            if (!tab) {
                reject(new Error(`Tab ${tabId} not found`));
                return;
            }

            // Check if the tab is already loaded.
            if (tab.status === 'complete') {
                resolve(true);
            } else {
                // Wait for the tab to load, or return an error if that never happens.
                // a) Add a listener for tabs updates.
                function listener(tabId: number, changeInfo: chrome.tabs.TabChangeInfo) {
                    if (tabId === tab.id && changeInfo.status === 'complete') {
                        chrome.tabs.onUpdated.removeListener(listener);
                        clearInterval(interval);
                        resolve(true);
                    }
                }
                chrome.tabs.onUpdated.addListener(listener);

                // b) Every 5 seconds check if the tab is loaded.
                const interval = setInterval(() => {
                    chrome.tabs.get(tabId, (tab) => {
                        if (tab && tab.status === 'complete') {
                            clearInterval(interval);
                            chrome.tabs.onUpdated.removeListener(listener);
                            resolve(true);
                        }
                    });
                }, 5_000);

                // c) If the tab don't loads after some time, return an error.
                setTimeout(() => {
                    chrome.tabs.onUpdated.removeListener(listener);
                    clearInterval(interval);
                    reject(new Error(`Tab ${tabId} did not finish loading in time`));
                }, 120_000); // Adjust timeout as needed.
            }
        });
    });
}

// ----- Play messages history ----- //

const MAX_HISTORY_LENGTH = 15;

type PlayHistoryMessage = (PlayMessage | PlaySuiteMessage | RunTestMessage | RunSuiteMessage) & {
    // Properties that may be set dynamically during runtime
    loginTried?: boolean;
    openTabs?: boolean;
};

interface IPlayHistory {
    messages: PlayHistoryMessage[];
    push: (message: PlayHistoryMessage) => void;
    getMessage: (tabId: number) => Promise<PlayHistoryMessage | undefined>;
    getTabs: (message: PlayHistoryMessage) => Promise<number[]>;
    getVariantTabIds: (message: PlayHistoryMessage) => string[];
}

function getVariantTabIdsFromVariants(variants: Variant[], iterationCount: number) {
    const res = [];
    for (const variant of variants) {
        for (let i = 1; i <= iterationCount; i++) {
            const variantTabId = generateTabId(variant.id, i);
            res.push(variantTabId);
        }
    }
    return res;
}

export const PlayHistory: IPlayHistory = {
    messages: [],

    /**
     * Push a message into the history.
     */
    push(message: PlayHistoryMessage) {
        this.messages.push(message);

        if (this.messages.length > MAX_HISTORY_LENGTH) {
            this.messages.splice(0, this.messages.length - MAX_HISTORY_LENGTH);
        }
    },

    /**
     * Gets all the variant tabs ids from a message.
     */
    getVariantTabIds(message: PlayHistoryMessage) {
        if (message.type === 'play') {
            return getVariantTabIdsFromVariants(
                message.variants || [],
                message.test?.iteration_count || 1,
            );
        }

        if (message.type === 'runTest') {
            return getVariantTabIdsFromVariants(
                message.test?.variants || [],
                message.test?.iteration_count || 1,
            );
        }

        if (message.type === 'playSuite') {
            let res: string[] = [];
            for (let i = 0; i < message.items.length; i++) {
                const itemMsg = message.items[i];
                res = res.concat(
                    getVariantTabIdsFromVariants(
                        itemMsg.variants || [],
                        itemMsg.test?.iteration_count || 1,
                    ),
                );
            }
            return res;
        }

        if (message.type === 'runSuite') {
            let res: string[] = [];
            for (let i = 0; i < message.tests.length; i++) {
                const itemMsg = message.tests[i];
                res = res.concat(
                    getVariantTabIdsFromVariants(
                        itemMsg.variants || [],
                        itemMsg.iteration_count || 1,
                    ),
                );
            }
            return res;
        }

        return [];
    },

    /**
     * Gets all tabs from a message (assuming that they are tabs open related to that message).
     */
    async getTabs(message) {
        const res: number[] = [];
        const variantTabIds = this.getVariantTabIds(message);
        const { tabsDictionary } = await storage.local.get('tabsDictionary');

        for (const variantTabId of variantTabIds) {
            const tab = tabsDictionary[variantTabId];
            if (tab) {
                res.push(tab);
            }
        }
        return res;
    },

    /**
     * Given a tab ID, gets the message that was responsible for opening the tab (if any).
     */
    async getMessage(tabId: number) {
        const { tabsDictionary } = await storage.local.get('tabsDictionary');
        const variantTabId =
            Object.keys(tabsDictionary).find(
                (dictKey: string) => tabsDictionary[dictKey]?.id === tabId,
            ) ?? '';

        // CAVEAT: Find the most recent message that matches (since the same test executed at a different time will have the same ID).
        return this.messages
            .slice()
            .reverse()
            .find((message: PlayHistoryMessage) => {
                const variantTabIds = this.getVariantTabIds(message);
                return variantTabIds.indexOf(variantTabId) >= 0;
            });
    },
};
