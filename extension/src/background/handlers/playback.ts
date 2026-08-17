/**
 * Playback and test running message handlers.
 * Handles test execution, suite runs, login flows, and related lifecycle events.
 */
import Browser, { storage } from 'webextension-polyfill';
import { loadTab, PlayHistory, waitForTabToLoad } from '../utils';
import { deconstructTabId, generateTabId, safelyRemoveTab } from '../../utils';
import {
    checkPlayQueue,
    isTestEnqueued,
    playTestVariants,
    playTestSuite,
    removeTestFromQueue,
    RunningState,
    updateRunningLimit,
} from '../lib/playing';
import { dictionaryMutex } from '../../lib/mutex';
import { createTestRun, deleteVariantRun, stopSuiteRun, stopTestRun } from '../lib/api';
import { getEnvironmentLogin, EnvironmentLogin } from '../lib/evaluation';
import { lastToken, loginsLaunched, LoginContext, LOGIN_SUCCESS_THRESHOLD } from '../state';

/**
 * Opens a new tab and starts playing the login steps.
 */
async function playLogin(context: LoginContext, loginData: EnvironmentLogin) {
    const { tab } = await loadTab({
        initialURL: context.environment.auth_url ?? context.environment.url,
        tabConfig: { active: false },
        windowId: context.windowId,
    });

    if (tab.id) {
        await waitForTabToLoad(tab.id);
        Browser.tabs
            .sendMessage(tab.id, {
                type: 'play',
                subType: 'login',
                loginId: context.loginId,
                evaluation: { variant_run_id: null, token: lastToken },
                events: loginData.auth_replay_json.events,
                shouldRemoveAfter: true,
                variantTabId: null,
                testId: context.testId,
                environment: context.environment,
            })
            .catch((error) => {
                console.error('Failed to send play login message to tab:', error);
            });
    }

    return tab;
}

/**
 * Deletes a variant run based on tab ID from the dictionary.
 */
async function deleteVariantRunFromTab(tabId: number) {
    const { tabsDictionary } = await storage.local.get('tabsDictionary');
    const variantTabId = Object.keys(tabsDictionary).find(
        (dictKey: string) => tabsDictionary[dictKey]?.id === tabId,
    );
    if (variantTabId && tabsDictionary[variantTabId]) {
        if (lastToken) {
            const { variantId } = deconstructTabId(variantTabId);
            deleteVariantRun(lastToken, variantId);
        }
    }
}

/**
 * Handler for 'play' message from popup (with variants).
 * Runs a single test with its variants.
 */
export async function handlePlay(message: PlayMessage) {
    PlayHistory.push(message);
    playTestVariants(
        {
            environment: message.environment,
            initialURL: message.initialURL,
            tabConfig: message.tabConfig
                ? { active: message.tabConfig.active ?? false }
                : { active: false },
            shouldRemoveAfter: message.shouldRemoveAfter,
            evaluation: {
                token: message.evaluation.token,
                test_run_id: message.evaluation.test_run_id ?? '',
            },
            variants: message.variants,
            test: message.test,
        },
        message.openTabs,
        true,
        0,
        10,
        45,
    );
}

/**
 * Handler for 'playSuite' message from popup.
 * Runs a group of tests.
 */
export async function handlePlaySuite(message: PlaySuiteMessage) {
    PlayHistory.push(message);
    console.log('Pushed to PlayHistory', message);
    console.log('PlayList', message.items);
    const playDataItems = message.items.map((item) => ({
        ...item,
        shouldRemoveAfter: true,
        tabConfig: item.tabConfig ? { active: item.tabConfig.active ?? false } : { active: false },
        evaluation: { token: item.evaluation.token, test_run_id: item.evaluation.test_run_id },
    }));
    playTestSuite(playDataItems, message.browser_max_replay_tabs ?? 5, 10, 45);
}

/**
 * Handler for 'stoppedPlaying' message from content script.
 * Called when a test has finished running.
 */
export async function handleStoppedPlaying(
    message: StoppedPlayingMessage,
    sender?: chrome.runtime.MessageSender,
) {
    console.log(
        `[handleStoppedPlaying] Tab finished, variantTabId: ${message.variantTabId}, shouldRemoveAfter: ${message.shouldRemoveAfter}`,
    );

    if (message.shouldRemoveAfter) {
        // Update dictionary with mutex to prevent race conditions
        const variantTabId = message.variantTabId;
        await dictionaryMutex.runExclusive(async () => {
            const { tabsDictionary } = await storage.local.get('tabsDictionary');
            const tabCount = Object.keys(tabsDictionary || {}).length;
            console.log(
                `[handleStoppedPlaying] Removing ${variantTabId} from dictionary. Before: ${tabCount} tabs`,
            );
            delete tabsDictionary[variantTabId];
            await storage.local.set({ tabsDictionary });
            console.log(`[handleStoppedPlaying] After removal: ${tabCount - 1} tabs`);
        });

        // Close tab.
        safelyRemoveTab(sender?.tab?.id);
    }

    // Play next enqueued test (if any).
    // Note: checkPlayQueue has its own mutex, so we await it to ensure proper sequencing
    console.log(
        `[handleStoppedPlaying] Calling checkPlayQueue, queue length: ${RunningState.queue.length}`,
    );
    await checkPlayQueue();
    console.log(`[handleStoppedPlaying] checkPlayQueue completed`);
}

/**
 * Handler for 'testRunStopped' message from content script.
 */
export async function handleTestRunStopped(message: TestRunStoppedMessage) {
    const testId = message.test?.id;
    if (testId && isTestEnqueued(testId)) {
        removeTestFromQueue(testId);
    }
}

/**
 * Handler for 'testVariantRunStopped' message from content script.
 */
export async function handleTestVariantRunStopped() {
    // CAVEAT: No need to close the related tabs, since that's done by the content script.
    await checkPlayQueue();
}

/**
 * Handler for 'redirectedToLogin' message from content script.
 * Triggered when the user has been redirected to a login screen.
 */
export async function handleRedirectedToLogin(
    sender?: chrome.runtime.MessageSender,
    _handleStandardMessageFn?: (message: RuntimeMessage) => Promise<unknown>,
    _handleExternalMessageFn?: (message: RuntimeMessage) => Promise<unknown>,
) {
    const playMessage = await PlayHistory.getMessage(sender?.tab?.id ?? 0);
    const tabId = sender?.tab?.id || 0;

    if (RunningState.isLoggingIn) {
        await deleteVariantRunFromTab(tabId);
        safelyRemoveTab(tabId);
        return;
    }

    RunningState.isLoggingIn = true;
    RunningState.queue = [];

    if (playMessage) {
        console.log('playMessage', playMessage);

        // Extract tests data based on message type
        type TestDataItem = { test?: Test; testRunId?: string; environment?: Environment };
        let testsData: TestDataItem[] = [];
        let messageEnvironment: Environment | undefined;

        if (playMessage.type === 'runSuite') {
            testsData = playMessage.tests.map((t) => ({
                test: t,
                testRunId: t.testRun?.id,
                environment: playMessage.environment,
            }));
            messageEnvironment = playMessage.environment;
        } else if (playMessage.type === 'playSuite') {
            testsData = playMessage.items.map((item) => ({
                test: item.test,
                environment: item.environment,
            }));
            messageEnvironment = playMessage.items[0]?.environment;
        } else if (playMessage.type === 'runTest') {
            testsData = [
                {
                    test: playMessage.test,
                    testRunId: playMessage.testRun?.id,
                    environment: playMessage.environment,
                },
            ];
            messageEnvironment = playMessage.environment;
        } else if (playMessage.type === 'play') {
            testsData = [{ test: playMessage.test, environment: playMessage.environment }];
            messageEnvironment = playMessage.environment;
        }

        // Remove all enqueued tests.

        if (playMessage.loginTried) {
            console.log('login already tried');
            return;
        }

        // Check if a login for this message wasn't already launched (which happens for tests suites)
        // or if the extension already tried to login but nevertheless the user was redirected again.
        if (playMessage.uid) {
            loginsLaunched.push(playMessage.uid);
        }

        // Get Auth Replay data and run login.
        const environment = messageEnvironment ?? testsData?.[0]?.environment;

        console.log('environment', environment);

        const loginReplay = environment?.id
            ? await getEnvironmentLogin(lastToken, environment.id)
            : null;

        console.log('loginReplay', loginReplay);

        if (loginReplay && environment) {
            playLogin(
                {
                    environment,
                    testId: testsData[0]?.test?.id ?? testsData[0]?.testRunId ?? '',
                    loginId: playMessage.uid ?? '',
                    windowId: sender?.tab?.windowId ?? 0,
                },
                loginReplay,
            );
        }

        // Deletes variant run and closes tab
        await deleteVariantRunFromTab(tabId);
        safelyRemoveTab(tabId);
    }
}

/**
 * Handler for 'loginCompleted' message from content script.
 * Called when a login replay was completed.
 */
export async function handleLoginCompleted(
    message: LoginCompletedMessage,
    sender?: chrome.runtime.MessageSender,
    handleStandardMessageFn?: (message: RuntimeMessage) => Promise<unknown>,
    handleExternalMessageFn?: (message: RuntimeMessage) => Promise<unknown>,
) {
    RunningState.isLoggingIn = false;

    if (message.shouldRemoveAfter) {
        safelyRemoveTab(sender?.tab?.id);
    }

    const idIndex = loginsLaunched.indexOf(message.loginId);
    if (idIndex >= 0) {
        loginsLaunched.splice(idIndex, 1);
    }

    // Re-launch (or abort) the test(s) that initiated the login process.
    const playMessage = PlayHistory.messages
        ?.slice()
        ?.reverse()
        ?.find((playMsg) => playMsg.uid === message.loginId);

    if (playMessage) {
        // Set flag to prevent the re-launched test to try to login again.
        playMessage.loginTried = true;

        // Check the success rate to see if the user was logged.
        if (message.successRate >= LOGIN_SUCCESS_THRESHOLD) {
            console.log('Re-launch test', playMessage);

            // clear running cache
            RunningState.variantRunCache = {};

            if (playMessage.type === 'runTest' || playMessage.type === 'runSuite') {
                handleExternalMessageFn?.({ ...playMessage, openTabs: true } as RuntimeMessage);
            } else {
                handleStandardMessageFn?.({ ...playMessage, openTabs: true } as RuntimeMessage);
            }
        } else {
            const token = message.evaluation?.token || lastToken;
            if (playMessage.type === 'runTest') {
                console.log('Abort test', playMessage);
                const testRunId = message.evaluation?.test_run_id || message.test?.testRunId;
                if (testRunId && token) {
                    stopTestRun(lastToken, testRunId);
                }
            }
            if (playMessage.type === 'runSuite') {
                console.log('Abort suite', playMessage);
                const suiteRunId = message.evaluation?.suite_run_id || message.suiteRunId;
                if (suiteRunId && token) {
                    stopSuiteRun(lastToken, suiteRunId);
                }
            }
        }
    }
}

/**
 * Handler for external 'runTest' message from web application.
 */
export async function handleExternalRunTest(
    message: RunTestMessage,
    sendResponse?: (response: unknown) => void,
) {
    // Unpack variables.
    const token = message.token;
    const test = message.test;
    const environment = message.environment;
    const suiteRunId = message.suiteRunId;
    const idleTimeout = message.idleTimeout;
    const totalTimeout = message.totalTimeout;

    if (message.browser_max_replay_tabs) {
        updateRunningLimit(message.browser_max_replay_tabs);
    }

    // Create a test run (if need).
    if (!message.testRun) {
        message.testRun = await createTestRun(token, {
            environment_id: environment.id,
            test_id: test.id,
            initiation_type: 'Manual',
            suite_run_id: suiteRunId || null,
        });
    }
    PlayHistory.push(message);

    // Play variants.
    playTestVariants(
        {
            environment,
            initialURL: environment.url,
            tabConfig: { active: false },
            shouldRemoveAfter: true,
            evaluation: { token, test_run_id: message.testRun?.id },
            variants: test.variants,
            test,
        },
        true,
        true,
        0,
        idleTimeout,
        totalTimeout,
    );

    sendResponse?.({ success: true });
}

/**
 * Handler for external 'runSuite' message from web application.
 */
export async function handleExternalRunSuite(
    message: RunSuiteMessage,
    sendResponse?: (response: unknown) => void,
) {
    console.log('runSuite', message);

    // Unpack variables.
    const token = message.token;
    const tests = message.tests;
    const environment = message.environment;
    const suiteRunId = message.suiteRunId;
    const maxReplayTabs = message.maxReplayTabs;
    const idleTimeout = message.idleTimeout;
    const totalTimeout = message.totalTimeout;

    const playList: PlaySuiteItem[] = [];
    for (let i = 0; i < tests.length; i++) {
        const test = tests[i];

        // Create a test run (if need).
        if (!test.testRun) {
            test.testRun = await createTestRun(token, {
                environment_id: environment.id,
                test_id: test.id,
                initiation_type: 'Manual',
                suite_run_id: suiteRunId || null,
            });
        }

        // Play variants.
        playList.push({
            environment,
            initialURL: environment.url,
            tabConfig: { active: false },
            evaluation: { token, test_run_id: test.testRun.id },
            variants: test.variants,
            test,
        });
    }

    // CAVEAT: We push the message here so we save also the test runs.
    PlayHistory.push(message);
    console.log('pushed to PlayHistory', message);
    console.log('playList', playList);

    playTestSuite(playList, maxReplayTabs, idleTimeout, totalTimeout);
    sendResponse?.({ success: true });
}

/**
 * Handler for external 'stopTest' message from web application.
 */
export async function handleExternalStopTest(
    message: StopTestMessage,
    sendResponse?: (response: unknown) => void,
) {
    // unpack variables
    const token = message.token;
    const testRunId = message.test.testRunId;
    const variants = message.test.variants;
    const iterationCount = message.test.iteration_count;

    // Check if test is running or if it's enqueued.
    if (isTestEnqueued(message.test.id)) {
        // Remove test from queue.
        removeTestFromQueue(message.test.id);
    } else {
        // Stop the test run.
        if (testRunId) await stopTestRun(token, testRunId);
        const { tabsDictionary } = await storage.local.get('tabsDictionary');

        // Close the corresponding tabs.
        for (const variant of variants || []) {
            for (let i = 1; i <= iterationCount; i++) {
                const variantTabId = generateTabId(variant.id, i);
                const { id: tabId } = tabsDictionary[variantTabId] ?? {};
                if (tabId) {
                    await safelyRemoveTab(tabId);
                }
            }
        }

        // Play next enqueued test.
        checkPlayQueue();
    }

    sendResponse?.({ success: true });
}

/**
 * Handler for external 'testLogin' message from web application.
 * This is used to TEST an auto-login recording - the tab stays open so the user can see the result.
 */
export async function handleExternalTestLogin(
    message: TestLoginMessage,
    sendResponse?: (response: unknown) => void,
) {
    const token = message.token;

    try {
        // get auth replay data
        const loginReplay = await getEnvironmentLogin(token, message.environmentId);
        if (!loginReplay) {
            console.error('No login replay data found for environment:', message.environmentId);
            sendResponse?.({ success: false, error: 'No login replay data found' });
            return;
        }

        if (
            !loginReplay.auth_replay_json?.events ||
            loginReplay.auth_replay_json.events.length === 0
        ) {
            console.error('Login replay has no events:', message.environmentId);
            sendResponse?.({ success: false, error: 'Login replay has no events' });
            return;
        }

        const { tab } = await loadTab({
            initialURL: message.initialURL,
            tabConfig: { active: true },
        });

        if (tab.id) {
            await waitForTabToLoad(tab.id);
            Browser.tabs
                .sendMessage(tab.id, {
                    type: 'play',
                    subType: 'login',
                    loginId: undefined,
                    evaluation: { variant_run_id: null, token: lastToken },
                    events: loginReplay.auth_replay_json.events,
                    // For testing login, keep the tab open so user can see the result
                    shouldRemoveAfter: false,
                    variantTabId: null,
                    testId: undefined,
                    environment: undefined,
                    // Provide reasonable timeout values for login replay
                    idleTimeout: 10,
                    totalTimeout: 45,
                })
                .catch((error) => {
                    console.error('Failed to send test login play message to tab:', error);
                });
        }

        sendResponse?.({ success: !!tab });
    } catch (error) {
        console.error('Failed to handle test login:', error);
        sendResponse?.({ success: false, error: String(error) });
    }
}
