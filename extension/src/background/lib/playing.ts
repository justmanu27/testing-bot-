import Browser, { storage, tabs } from 'webextension-polyfill';

import { generateTabId } from '../../utils';
import { loadTab, waitForTabToLoad } from '../utils';
import { createVariantRun } from '../../popup/lib/VariantRun';
import { queueMutex, dictionaryMutex } from '../../lib/mutex';

interface TabConfigData {
    active?: boolean;
}

interface EvaluationData {
    token: string;
    test_run_id: string;
}

interface PlayData {
    environment: Environment;
    evaluation: EvaluationData;
    initialURL: string;
    shouldRemoveAfter?: boolean;
    tabConfig?: TabConfigData;
    test: Test;
    variants: Variant[];
}

interface QueueItem {
    message: PlayData;
    variant: Variant;
    iteration: number;
    windowId: number;
    idleTimeout: number;
    totalTimeout: number;
}

interface VariantRunDict {
    [Key: string]: VariantRun | 'loading';
}

const DEFAULT_MAX_RUNNING = 5;

export const RunningState = {
    queue: [] as QueueItem[],
    runningLimit: DEFAULT_MAX_RUNNING,
    variantRunCache: {} as VariantRunDict,
    isLoggingIn: false,
    windowId: -1,
};

// Counts the number of tabs where tests are being run.
export async function countRunningTabs() {
    const tabList = await chrome.tabs.query({});

    // Use mutex to ensure consistent read of dictionary
    const count = await dictionaryMutex.runExclusive(async () => {
        const { tabsDictionary } = await storage.local.get('tabsDictionary');

        // Ideally the dictionary should only contain entries for open tabs, but for safety we check that the tab is still open.
        const keys = Object.keys(tabsDictionary || {});
        return keys.reduce(
            (acc, key) =>
                acc + (tabList.findIndex((tab) => tab.id === tabsDictionary[key]?.id) >= 0 ? 1 : 0),
            0,
        );
    });

    return count;
}

export async function checkPlayQueue() {
    // Use mutex to prevent concurrent execution of queue processing
    // This prevents race conditions when multiple evaluations complete simultaneously
    await queueMutex.runExclusive(async () => {
        const runningTestsCount = await countRunningTabs();
        const queueLength = RunningState.queue.length;

        console.log(
            `[checkPlayQueue] Running: ${runningTestsCount}, Queued: ${queueLength}, Limit: ${RunningState.runningLimit}`,
        );

        // Check if currently running is 0, and the queue is empty
        if (runningTestsCount === 0 && queueLength === 0) {
            console.log('[checkPlayQueue] No more tests to run, clearing cache');
            RunningState.variantRunCache = {};

            // close window
            console.log('[checkPlayQueue] Closing window', RunningState.windowId);
            if (RunningState.windowId !== -1) {
                await Browser.windows.remove(RunningState.windowId);
                RunningState.windowId = -1;
            }

            // Check all windows for tabs with the running URL just in case
            const allWindows = await Browser.windows.getAll({ populate: true });
            for (const window of allWindows) {
                if (window.tabs) {
                    const hasCloseTab = window.tabs.some((tab) => tab.url === 'about:blank');
                    if (hasCloseTab && window.id) {
                        await Browser.windows.remove(window.id);
                    }
                }
            }
            return;
        }

        // Calculate how many slots are available
        const availableSlots = Math.max(RunningState.runningLimit - runningTestsCount, 0);

        // Launch as many queued items as we have available slots
        const itemsToLaunch: QueueItem[] = [];
        while (RunningState.queue.length > 0 && itemsToLaunch.length < availableSlots) {
            const item = RunningState.queue.shift();
            if (item) {
                itemsToLaunch.push(item);
            }
        }

        if (itemsToLaunch.length > 0) {
            console.log(
                `[checkPlayQueue] Launching ${itemsToLaunch.length} items, ${RunningState.queue.length} remaining in queue`,
            );
        }

        // Launch all items concurrently using allSettled to ensure all are attempted even if some fail
        const results = await Promise.allSettled(
            itemsToLaunch.map((item) =>
                playTestVariantIteration(
                    item.variant,
                    item.iteration,
                    item.message,
                    true,
                    item.windowId,
                    item.idleTimeout,
                    item.totalTimeout,
                ),
            ),
        );

        // Log any failures
        results.forEach((result, index) => {
            if (result.status === 'rejected') {
                console.error(`[checkPlayQueue] Failed to launch item ${index}:`, result.reason);
            }
        });
    });
}

export function isTestEnqueued(testId: string) {
    return RunningState.queue.findIndex((itemData) => itemData.message?.test?.id === testId) >= 0;
}

export function removeTestFromQueue(testId: string) {
    const oldQueue = RunningState.queue;
    const newQueue = [...RunningState.queue].filter((item) => item.message?.test?.id !== testId);

    RunningState.queue = newQueue;

    // Return true if at least one item was removed from the queue.
    return oldQueue.length !== newQueue.length;
}

export async function playTestSuite(
    allMessages: PlayData[],
    maxReplayTabs: number | string,
    idleTimeout: number,
    totalTimeout: number,
) {
    updateRunningLimit(maxReplayTabs);

    const windowObj = await Browser.windows.create({ focused: false });
    RunningState.windowId = windowObj.id ?? -1;

    for (let i = 0; i < allMessages.length; i++) {
        const message = allMessages[i];
        await playTestVariants(message, true, true, windowObj.id, idleTimeout, totalTimeout);
    }
}

export function updateRunningLimit(newLimit: number | string) {
    if (typeof newLimit === 'string') {
        newLimit = parseInt(newLimit, 5);
    }

    RunningState.runningLimit = isNaN(newLimit) || newLimit < 1 ? DEFAULT_MAX_RUNNING : newLimit;
}

export async function playTestVariants(
    message: PlayData,
    openTabs = false,
    useQueue = false,
    windowId = 0,
    idleTimeout: number,
    totalTimeout: number,
) {
    // check if we should ignore playing and clear the queue (for when logging in)
    if (RunningState.isLoggingIn) {
        RunningState.queue = [];
        console.log('ignoring playing because we are logging in');
        return;
    }

    if (openTabs && windowId <= 0) {
        const windowObj = await Browser.windows.create({
            focused: message.tabConfig?.active || false,
        });
        windowId = windowObj.id ?? 0;
        RunningState.windowId = windowId;
    }

    // Convert message into a list of queue items.
    const allVariantIterations = [] as QueueItem[];
    for (const variant of (message.variants || []) as Variant[]) {
        for (let i = 1; i <= message.test.iteration_count; i++) {
            allVariantIterations.push({
                message,
                iteration: i,
                variant,
                windowId,
                idleTimeout,
                totalTimeout,
            });
        }
    }

    // Check how many iterations can be run at the same time.
    let iterationsToRun = allVariantIterations;
    const runningTestsCount = await countRunningTabs();
    const availableSlots = useQueue
        ? Math.max(RunningState.runningLimit - runningTestsCount, 0)
        : allVariantIterations.length;

    console.log(
        `[playTestVariants] Total iterations: ${allVariantIterations.length}, Running: ${runningTestsCount}, Available slots: ${availableSlots}, Limit: ${RunningState.runningLimit}`,
    );

    // Enqueue iterations that can't be run for now.
    if (allVariantIterations.length > availableSlots) {
        iterationsToRun = allVariantIterations.slice(0, availableSlots);
        const itemsToEnqueue = allVariantIterations.slice(availableSlots);
        RunningState.queue = RunningState.queue.concat(itemsToEnqueue);
        console.log(
            `[playTestVariants] Launching ${iterationsToRun.length}, Enqueuing ${itemsToEnqueue.length}, Queue now has ${RunningState.queue.length} items`,
        );
    }

    // Play iterations that don't need to be enqueued.
    for (let i = 0; i < iterationsToRun.length; i++) {
        const item = iterationsToRun[i];
        await playTestVariantIteration(
            item.variant,
            item.iteration,
            item.message,
            openTabs,
            item.windowId,
            item.idleTimeout,
            item.totalTimeout,
        );
    }
}

async function playTestVariantIteration(
    variant: Variant,
    iteration: number,
    message: PlayData,
    openTabs = false,
    windowId = 0,
    idleTimeout: number,
    totalTimeout: number,
) {
    const variantIterationId = `${variant.id}:${iteration}`;
    console.log(`[playTestVariantIteration] Starting ${variantIterationId}, windowId: ${windowId}`);

    try {
        // Create variant run on the first iteration (and read it from the cache on the other iterations).
        let variantRun = RunningState.variantRunCache[variant.id];

        if (!variantRun) {
            console.log(`[playTestVariantIteration] Creating variant run for ${variant.id}`);
            RunningState.variantRunCache[variant.id] = 'loading';

            variantRun = await createVariantRun(
                message.evaluation.token,
                {
                    variant_id: variant.id,
                    test_run_id: message.evaluation.test_run_id,
                },
                6,
            );

            RunningState.variantRunCache[variant.id] = variantRun;
            console.log(`[playTestVariantIteration] Variant run created for ${variant.id}`);
        }

        // Open tab (if need) and wait for the tab to load (if didn't loaded, then skip this test).
        let tab;
        let variantTabId;
        if (openTabs) {
            console.log(`[playTestVariantIteration] Loading tab for ${variantIterationId}`);
            const tabData = await loadTab({
                ...message,
                variantId: variant.id,
                iteration,
                windowId,
            });
            tab = tabData.tab;
            variantTabId = tabData.variantTabId;
            console.log(
                `[playTestVariantIteration] Tab loaded for ${variantIterationId}, tabId: ${tab?.id}`,
            );
        } else {
            const { tabsDictionary } = await storage.local.get('tabsDictionary');
            variantTabId = generateTabId(variant.id, iteration);
            tab = tabsDictionary[variantTabId];
        }

        // Wait for tab to load, and then send message to the content script of the tab to run the test.
        const loaded = await waitForTabToLoad(tab?.id);
        if (loaded) {
            // check that variantRun is loading, if so then wait for it to finish loading.
            if (variantRun === 'loading') {
                console.log(
                    `[playTestVariantIteration] Waiting for variant run to finish loading for ${variant.id}`,
                );
                while (RunningState.variantRunCache[variant.id] === 'loading') {
                    await new Promise((resolve) => setTimeout(resolve, 1000));
                }
                variantRun = RunningState.variantRunCache[variant.id];
            }

            if (variantRun === 'loading') {
                console.log(
                    `[playTestVariantIteration] Variant run still loading, skipping ${variantIterationId}`,
                );
                return;
            }

            console.log(
                `[playTestVariantIteration] Sending play message for ${variantIterationId}`,
            );
            tabs.sendMessage(tab.id ?? 0, {
                type: 'play',
                events: variant.replay_json.events,
                evaluation: { ...message.evaluation, variant_run_id: variantRun.id },
                shouldRemoveAfter: message.shouldRemoveAfter ?? true,
                variantTabId,
                environment: message.environment,
                idleTimeout,
                totalTimeout,
            });
        } else {
            console.log(`[playTestVariantIteration] Tab failed to load for ${variantIterationId}`);
        }
    } catch (error) {
        console.error(`[playTestVariantIteration] Error for ${variantIterationId}:`, error);
        throw error; // Re-throw so Promise.allSettled can capture it
    }

    // On the last iteration: update the active tab (if need).
    if (iteration === message.test.iteration_count) {
        if (message.tabConfig?.active) {
            const { tabsDictionary } = await storage.local.get('tabsDictionary');
            const lastVariantId = message.variants?.at(-1)?.id;
            if (lastVariantId) {
                const tab =
                    tabsDictionary[generateTabId(lastVariantId, message.test.iteration_count)];
                await tabs.update(tab.id, { active: true });
            }
        }
    }
}
