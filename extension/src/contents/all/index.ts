import './main.css';

import Browser from 'webextension-polyfill';

import Mutation from './mutation';
import Player from './player';
import Recorder from './recorder';
import {
    DetectLoginRedirect,
    getConversationHTML,
    getCurrentState,
    getCurrentTabId,
    getLastPlayData,
    removeRecordPanel,
    removeReOpenPanel,
    reOpenToSavePanel,
    showOverlayAndRedrawIfNeed,
    overlayFinishReplaying,
    PlayRecordingData,
    PlayState,
    RecordingTypes,
    RecordState,
    saveLastPlayData,
    Status,
    showRecordPanel,
    finishLoginRecordingOverlay,
    waitForTabToLoad,
} from './utils';

console.log('[bottest-ai]', 'Content script loaded');

// If the success rate is less than 25%, we assume the user needs to logged.
const SUCCESS_THRESHOLD_FOR_LOGIN = 0.25;

let status = Status.IDLE;

window.addEventListener(
    'load',
    async function () {
        const currentTabId = await getCurrentTabId();
        const currentState = await getCurrentState();
        console.log('[bottest-ai]', 'Page loaded', currentTabId, currentState);

        if (currentState && currentState.tabId === currentTabId) {
            const playData = await getLastPlayData();
            if (currentState.status === Status.PLAYING && playData) {
                console.log('[bottest-ai]', 'Resume playing');
                status = Status.PLAYING;
                showOverlayAndRedrawIfNeed();

                playRecording(playData, currentState.data as PlayState);
            }
            if (currentState.status === Status.RECORDING) {
                console.log('[bottest-ai]', 'Resume recording');
                status = Status.RECORDING;

                Recorder.resumeRecording(currentState.data as RecordState);

                showRecordPanel(
                    () => stopRecording(true),
                    () => cancelRecording(),
                );
            }
        }
    },
    false,
);

/**
 * Listen messages send by the background script.
 * Note that some messages originates on the popup script, which uses the background script as proxy.
 */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-expect-error
Browser.runtime.onMessage.addListener((message, _, sendResponse) => {
    console.log('[bottest-ai]', 'onMessage', { message }, status);

    if (message.type === 'getInitialURL') {
        console.log('[bottest-ai]', 'onMessage.getInitialURL', Recorder.getStartUrl());
        sendResponse(Recorder.getStartUrl());
    }

    if (message.type === 'getReplayJson') {
        console.log('[bottest-ai]', 'onMessage.getReplayJson', Recorder.recording);
        sendResponse(Recorder.recording);
    }

    if (message.type === 'getSuiteId') {
        console.log('[bottest-ai]', 'onMessage.getSuiteId', Recorder.suiteId);
        sendResponse(Recorder.suiteId);
    }

    if (message.type === 'getConversationHTML') {
        console.log(
            '[bottest-ai]',
            'onMessage.getConversationHTML',
            getConversationHTML(),
            message.selector_id,
        );
        sendResponse(getConversationHTML());
    }

    if (message.type === 'getStatus') {
        sendResponse(status);
    }

    if (message.type === 'setStatus') {
        status = message.status;
    }

    if (message.type === 'loadTab') {
        showOverlayAndRedrawIfNeed();
        status = Status.PLAYING;
    }

    if (message.type === 'play') {
        showOverlayAndRedrawIfNeed();
        status = Status.PLAYING;

        // wait for the tab to load
        waitForTabToLoad().then(() => {
            const { variant_run_id, token } = message.evaluation;
            playRecording({
                events: message.events,
                startTime: Date.now(),
                shouldRemoveAfter: message.shouldRemoveAfter,
                testId: message.test?.id ?? message.testId,
                token,
                variantRunId: variant_run_id,
                variantTabId: message.variantTabId,
                environment: message.environment,
                isLogin: message.subType === 'login',
                loginId: message.loginId,
                idleTimeout: message.idleTimeout,
                totalTimeout: message.totalTimeout,
            });
        });
    }

    if (message.type === 'record') {
        status = Status.RECORDING;
        Recorder.startRecording(RecordingTypes.TEST, message.initial ?? false);

        if (message.suiteId) {
            Recorder.setSuiteId(message.suiteId);
        }

        // Always show the recording panel on the page
        showRecordPanel(
            () => stopRecording(true),
            () => cancelRecording(),
        );
    }

    if (message.type === 'recordLogin') {
        status = Status.RECORDING;
        Recorder.startRecording(RecordingTypes.LOGIN);

        Recorder.setEnvironmentId(message.environmentId ?? null);

        showRecordPanel(
            () => stopRecording(true),
            () => cancelRecording(),
        );
    }

    if (message.type === 'stopRecording') {
        stopRecording(false);
    }

    if (message.type === 'stopPlaying') {
        status = Status.STOPPED_PLAYING;
        Player.stop();
    }

    if (message.type === 'cancelRecording') {
        cancelRecording();
    }

    if (message.type === 'closeOverlays') {
        removeRecordPanel();
        removeReOpenPanel();
    }

    if (message.type?.startsWith('get')) {
        return true;
    }
});

// ----- Play recording utilities ----- //

function playRecording(data: PlayRecordingData, resume: PlayState | null = null) {
    saveLastPlayData(data);

    if (
        !data.isLogin &&
        data.environment?.has_auth_replay &&
        data.environment?.auth_url &&
        data.environment?.auth_url !== data.environment?.url
    ) {
        DetectLoginRedirect.detectRedirect(data.environment?.auth_url);
    }

    // Override document.hidden and document.visibilityState to simulate always being visible
    Object.defineProperty(document, 'hidden', {
        value: false,
        configurable: true,
    });
    Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        configurable: true,
    });

    // Override window blur event
    window.onblur = () => {
        console.log('[bottest-ai]', 'Window blur intercepted');
    };

    // Dispatch visibilitychange event
    const visibilityChangeEvent = new Event('visibilitychange');
    document.dispatchEvent(visibilityChangeEvent);

    // Dispatch a focus event to simulate focus
    const focusEvent = new Event('focus');
    window.dispatchEvent(focusEvent);

    // Override document.hasFocus to always return true
    Object.defineProperty(document, 'hasFocus', {
        value: () => true,
        configurable: true,
    });

    Player.play(
        data.events,
        data.idleTimeout,
        data.totalTimeout,
        (totalWaitingTime, successRate) => onPlayRecordingEnd(data, totalWaitingTime, successRate),
        resume?.step ?? 0,
        resume?.accumulatedWaitingTime ?? [],
        resume !== null,
        resume?.notFoundCount ?? 0,
        data.isLogin,
    );
}

function onPlayRecordingEnd(
    data: PlayRecordingData,
    totalWaitingTime: number[],
    successRate: number,
) {
    Mutation.waitUntilChangesStops(
        (_count, endingWaitingTime) => {
            Browser.runtime.sendMessage({ type: 'focusRefocusTab' });

            // totalWaitingTime is the time we've spent waiting for mutations to stop (waiting for bot to start and finish response).
            // endingWaitingTime is the time we've spent waiting for the last mutation to stop.
            // Therefore for the full elapsed time, we just sum the two
            let elapsedTime = [...totalWaitingTime];
            if (elapsedTime.length > 0) {
                elapsedTime[elapsedTime.length - 1] += endingWaitingTime;
            } else {
                elapsedTime.push(endingWaitingTime);
            }
            Browser.runtime.sendMessage({
                type: 'consoleLog',
                data: `elapsedTime: ${elapsedTime}ms`,
            });

            overlayFinishReplaying();

            if (data.isLogin) {
                // Send login completed result.
                Browser.runtime.sendMessage({
                    type: 'loginCompleted',
                    testId: data.testId,
                    loginId: data.loginId,
                    shouldRemoveAfter: data.shouldRemoveAfter,
                    successRate,
                });
            } else {
                // Send play test result.
                Browser.runtime.sendMessage({
                    type: 'sendEvaluation',
                    elapsedTime,
                    variant_run_id: data.variantRunId,
                    html_blob: getConversationHTML(),
                    token: data.token,
                    successRate,
                });

                // If the success rate is too low, we assume that the user needs to be logged.
                // FIXME: We should also check if "has_auth_replay" is True and than Auth Replay wasn't already ran.
                if (successRate < SUCCESS_THRESHOLD_FOR_LOGIN) {
                    Browser.runtime.sendMessage({
                        type: 'redirectedToLogin',
                    });
                } else {
                    Browser.runtime.sendMessage({
                        type: 'stoppedPlaying',
                        shouldRemoveAfter: data.shouldRemoveAfter,
                        variantTabId: data.variantTabId,
                    });
                }
            }

            // send stopped playing message
            Browser.runtime.sendMessage({
                type: 'statusChange',
                status: 'stoppedPlaying',
                testData: data,
            });
            status = Status.STOPPED_PLAYING;
        },
        data.isLogin ?? false,
        data.idleTimeout,
        data.totalTimeout,
    );
}

// --- Cancel/Stop recording utilities --- //

function cancelRecording() {
    status = Status.IDLE;
    Recorder.clearRecording();
    Recorder.stop();
    removeRecordPanel();
}

function stopRecording(isComplete: boolean) {
    const isLogin = Recorder.type === RecordingTypes.LOGIN;
    status = isLogin ? Status.IDLE : isComplete ? Status.RECORD_COMPLETE : Status.STOPPED_RECORDING;
    Recorder.stop();
    removeRecordPanel();

    if (isLogin) {
        Browser.runtime.sendMessage({
            type: 'loginRecordingReady',
            recording: Recorder.recording,
            environmentId: Recorder.environmentId,
        });
        finishLoginRecordingOverlay();
    } else {
        // Remember user to open the extension's popup to save the Test recording.
        reOpenToSavePanel();
    }
}
