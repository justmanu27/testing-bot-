// ----- Utilities ----- //

import { JSONParseSafe, safeLocalStorageGetItem, safeLocalStorageSetItem } from '../../utils';
import {
    clearCurrentState,
    RecordState,
    RecordingTypes,
    saveCurrentState,
    CANCEL_BUTTON_ID,
    STOP_BUTTON_ID,
} from './utils';
import Mutation from './mutation';
import Selectors from './selector';

function getEventTarget(event: KeyboardEvent | MouseEvent, btnOrLnk = false) {
    if (typeof event.composedPath === 'function') {
        const path = event.composedPath();

        if (path.length > 0) {
            if (btnOrLnk) {
                for (const element of path) {
                    if (
                        element instanceof HTMLElement &&
                        (element.tagName === 'BUTTON' || element.tagName === 'A')
                    ) {
                        return element;
                    }
                }
            }

            // For keyboard events, try to find input, textarea, or contenteditable elements in the path
            if (event instanceof KeyboardEvent) {
                for (const element of path) {
                    if (
                        element instanceof HTMLElement &&
                        (element instanceof HTMLInputElement ||
                            element instanceof HTMLTextAreaElement ||
                            element.getAttribute('contenteditable') === 'true')
                    ) {
                        return element;
                    }
                }
            }

            return path[0] as HTMLElement;
        }
    }

    return event.target as HTMLElement;
}

// ----- Main ----- //

interface RecorderType {
    initialURL: string;
    isRecording: boolean;
    lastEventTime: number | null;
    mutationObserver: MutationObserver | null;
    shadowObservers: MutationObserver[];
    recording: RecordedEvent[];
    suiteId: string | null;
    environmentId: string | null;
    type: RecordingTypes;
    setEnvironmentId: (environmentId: string | null) => void;
    setSuiteId: (suiteId: string) => void;
    clearRecording: () => void;
    getStartUrl: () => string;
    getRecording: () => RecordedEvent[];
    pushEvent: (recordedEvent: RecordedEvent) => void;
    resumeRecording: (state: RecordState) => void;
    startRecording: (type: RecordingTypes, initial?: boolean) => void;
    addRecordingListeners: () => void;
    setupMutationObservers: () => void;
    stop: () => void;
    handleClickEvent: (event: MouseEvent) => void;
    handleKeyDownEvent: (event: KeyboardEvent) => void;
    handleKeyUpEvent: (event: KeyboardEvent) => void;
    handleKeyEvent: (type: 'keydown' | 'keyup', event: KeyboardEvent) => void;
    handleMutation: (mutationList: MutationRecord[]) => void;
}

const Recorder: RecorderType = {
    isRecording: false,
    lastEventTime: null,
    initialURL: window.location.href,
    recording: JSONParseSafe(safeLocalStorageGetItem('bot-chrome-extension_recording') || '[]'),
    environmentId: null,
    suiteId: null,
    type: RecordingTypes.TEST,

    setEnvironmentId(environmentId: string | null) {
        Recorder.environmentId = environmentId;
    },

    setSuiteId(suiteId: string) {
        Recorder.suiteId = suiteId;
    },

    clearRecording() {
        Recorder.recording = [];
        Recorder.lastEventTime = null;
        safeLocalStorageSetItem('bot-chrome-extension_recording', JSON.stringify([]));
        safeLocalStorageSetItem('bot-chrome-extension_start-url', ''); // FIXME: This can probably be removed.
    },

    getStartUrl() {
        return Recorder.initialURL;
    },

    getRecording() {
        return Recorder.recording || [];
    },

    pushEvent(recordedEvent) {
        // Calculate time delta.
        const now = Date.now();
        const delta = Recorder.lastEventTime ? now - Recorder.lastEventTime : 0;
        Recorder.lastEventTime = now;

        // Add delta to event.
        if (recordedEvent.type === 'mutation') {
            recordedEvent.deltaSum += delta;
        } else {
            recordedEvent.delta = delta;
        }

        // Update recording.
        // FIXME: it's probably redundant to save the recording on "bot-chrome-extension_recording".
        Recorder.recording.push(recordedEvent);
        safeLocalStorageSetItem(
            'bot-chrome-extension_recording',
            JSON.stringify(Recorder.recording),
        );
        saveCurrentState({
            type: Recorder.type,
            recording: Recorder.recording,
            initialURL: Recorder.initialURL,
            environmentId: Recorder.environmentId,
        });
    },

    resumeRecording(state: RecordState) {
        Recorder.type = state.type;
        Recorder.isRecording = true;
        Recorder.initialURL = state.initialURL;

        Recorder.recording = state.recording;
        Recorder.lastEventTime = Date.now();

        Recorder.setEnvironmentId(state.environmentId);

        Recorder.addRecordingListeners();
    },

    async startRecording(type: RecordingTypes, initial?: boolean) {
        Recorder.type = type;
        Recorder.isRecording = true;
        Recorder.initialURL = window.location.href;

        Recorder.clearRecording();
        await clearCurrentState();

        if (initial) {
            Recorder.recording.push({
                type: 'mutation',
                count: 6,
                deltaSum: 140,
            });
        }

        Recorder.addRecordingListeners();
    },

    addRecordingListeners() {
        document.addEventListener('click', Recorder.handleClickEvent, true);
        document.addEventListener('keydown', Recorder.handleKeyDownEvent);
        document.addEventListener('keyup', Recorder.handleKeyUpEvent);

        // Setup mutation observers for main DOM and shadow DOM
        Recorder.setupMutationObservers();
    },

    setupMutationObservers() {
        // Main mutation observer
        Recorder.mutationObserver = new MutationObserver((mutations) => {
            console.log('[bottest-ai DEBUG]', 'Main DOM mutation detected', mutations);
            Recorder.handleMutation(mutations);
        });

        Recorder.mutationObserver.observe(Mutation.getObserverTarget(), {
            attributes: false,
            childList: true,
            subtree: true,
        });

        // Shadow DOM observers
        Recorder.shadowObservers = [];

        // Direct shadow DOM observation
        const setupDirectShadowObservation = () => {
            // Find all shadow roots
            const elementsWithShadowRoots: Element[] = [];

            // Helper function to find all shadow roots in the document
            const findShadowRoots = (root: Element | Document = document.body) => {
                // Check if this element has a shadow root
                if (root instanceof Element && root.shadowRoot) {
                    elementsWithShadowRoots.push(root);

                    // Look inside the shadow root for elements with shadow roots
                    const shadowChildren = root.shadowRoot.querySelectorAll('*');
                    shadowChildren.forEach((el) => findShadowRoots(el));
                }

                // Check children
                if ('children' in root && root.children) {
                    Array.from(root.children).forEach((child) => findShadowRoots(child));
                }
            };

            // Start searching from document body
            findShadowRoots();

            // Observe each shadow root
            elementsWithShadowRoots.forEach((element) => {
                const shadowRoot = element.shadowRoot;

                // Make sure we're dealing with a valid shadow root
                if (shadowRoot) {
                    // Create a special shadow DOM observer
                    const shadowObserver = new MutationObserver((mutations) => {
                        console.log(
                            '[bottest-ai DEBUG]',
                            'Shadow DOM mutation detected!',
                            mutations,
                        );

                        // Process each mutation
                        mutations.forEach((_) => {
                            // Create a shadow mutation event
                            const newEvent: TMutationEvent = {
                                type: 'mutation',
                                count: 1,
                                deltaSum: 0,
                                isShadowDom: true,
                            };

                            Recorder.pushEvent(newEvent);
                        });
                    });

                    // Observe the shadow root with all possible options
                    shadowObserver.observe(shadowRoot, {
                        attributes: true,
                        childList: true,
                        subtree: true,
                        characterData: true,
                    });

                    // Keep track of the observer
                    Recorder.shadowObservers.push(shadowObserver);
                }
            });
        };

        // Set up initial observation
        setupDirectShadowObservation();

        // Set up a MutationObserver to detect when new shadow roots might be added
        const rootObserver = new MutationObserver(() => {
            setupDirectShadowObservation();
        });

        rootObserver.observe(document.body, {
            childList: true,
            subtree: true,
        });

        Recorder.shadowObservers.push(rootObserver);
    },

    async stop() {
        Recorder.isRecording = false;
        document.removeEventListener('click', Recorder.handleClickEvent, true);
        document.removeEventListener('keydown', Recorder.handleKeyDownEvent);
        document.removeEventListener('keyup', Recorder.handleKeyUpEvent);

        // Disconnect all observers
        Recorder.mutationObserver?.disconnect();
        if (Recorder.shadowObservers && Recorder.shadowObservers.length > 0) {
            Recorder.shadowObservers.forEach((observer) => observer.disconnect());
        }

        await clearCurrentState();
    },

    handleClickEvent(event) {
        // REQ: Ignore non-trusted events (some sites like Metric Insights generate these events when showing a response).
        if (!event.isTrusted) {
            return;
        }

        // REQ: Don't record when clicking the 'Stop recording' or 'Cancel' buttons.
        const eventTargetId = (event?.target as HTMLElement)?.id;
        if (eventTargetId === CANCEL_BUTTON_ID || eventTargetId == STOP_BUTTON_ID) {
            return;
        }

        // CAVEAT: We are assuming that if the element is the descendant of the button or a link, it's the button or link
        // that will be activated, but in some cases the child element could capture the event and execute a different action
        // (that's an antipattern, nevetheless some sites do it).
        const eventTarget = getEventTarget(event, true);

        console.log('[bottest-ai]', 'Recorder', 'Click event', eventTarget);

        const eventData: TMouseEvent = {
            type: 'click',
            elementPath: Selectors.getElementPath(eventTarget),
        };

        Recorder.pushEvent(eventData);

        console.log('[bottest-ai]', 'Recorder', 'Click event', eventData);
    },

    // ----- Event handlers ----- //

    // CAVEAT: We handle the 'Enter' key on 'keydown' because forms are usually submitted before the key is released.
    // And we handle all other keys on 'keyup' because we need to copy the content, which is updated after the key is released.
    handleKeyDownEvent(event) {
        if (event && (event.key === 'Enter' || event.metaKey === true)) {
            Recorder.handleKeyEvent('keydown', event);
        }
    },

    handleKeyUpEvent(event) {
        if (event && event.key !== 'Enter' && event.metaKey === false) {
            Recorder.handleKeyEvent('keyup', event);
        }
    },

    handleKeyEvent(type, event) {
        const eventTarget = getEventTarget(event);
        const content =
            eventTarget instanceof HTMLInputElement || eventTarget instanceof HTMLTextAreaElement
                ? eventTarget.value
                : eventTarget?.getAttribute('contenteditable')
                ? eventTarget.innerHTML
                : null;

        console.log('[bottest-ai]', 'Recorder', 'keyEvent', content, eventTarget);

        let eventData: TKeyboardEvent = {
            type,
            content,
            rawData: {
                bubbles: true,
                cancelable: true,
                code: event.code,
                key: event.key,
                keyCode: event.keyCode,
                which: event.which,
            },
            elementPath: Selectors.getElementPath(eventTarget),
        };

        // REQ: If two consecutive user events (ignoring DOM events between them) are keyup events for write
        // a letter (e.g. not 'Enter' keys) in the same target, we should "merge" the events into one (this way,
        // when playing a recording, we won't reproduce pressing each key).
        if (type === 'keyup' && isKeyUpMergeable(event) && Recorder.recording.length > 0) {
            const reversedRecording = Recorder.recording.slice().reverse();
            const previousEvent = reversedRecording.find(
                (event: RecordedEvent) => event.type !== 'mutation',
            );

            // CAVEAT: Comparing the JSON values of the paths isn't an elegant solution, but it works.
            if (
                previousEvent?.type === 'keyup' &&
                isKeyUpMergeable(previousEvent?.rawData) &&
                JSON.stringify(previousEvent?.elementPath) === JSON.stringify(eventData.elementPath)
            ) {
                // Remove previous event(s).
                const previousIndex = Recorder.recording.indexOf(previousEvent);
                Recorder.recording.splice(previousIndex, Recorder.recording.length - previousIndex);

                // Create a 'merged' keyup event.
                eventData = {
                    ...previousEvent,
                    content: eventData.content,
                    rawData: eventData.rawData,
                };
            }
        }

        Recorder.pushEvent(eventData);

        console.log('[bottest-ai]', 'Recorder', `${type} event`, eventData);
    },

    handleMutation(mutationList) {
        // Only process mutations for the main DOM here
        // Shadow DOM mutations are handled directly in the shadow observer
        for (const mutation of mutationList) {
            // NOTE: For now we are ignoring 'attributes' mutations.
            if (mutation.type === 'childList' && Mutation.isMutationRelevant(mutation)) {
                const prevEvent =
                    Recorder.recording.length > 0
                        ? Recorder.recording[Recorder.recording.length - 1]
                        : null;
                let newEvent = null;

                // Check if the previous event was also a mutation.
                if (prevEvent?.type === 'mutation' && !prevEvent.isShadowDom) {
                    Recorder.recording.pop();
                    newEvent = prevEvent;
                    newEvent.count++;
                } else {
                    newEvent = {
                        type: 'mutation',
                        count: 1,
                        deltaSum: 0,
                    } as TMutationEvent;
                }

                Recorder.pushEvent(newEvent as TMutationEvent);

                console.log('[bottest-ai]', 'Recorder', 'Mutation-Observer', newEvent);
            }
        }
    },
    mutationObserver: null,
    shadowObservers: [],
};

// To avoid merging ALL keyup events, and provoke for special keys to be ignored (like F5 or MediaPlay), we must define
// a whitelist of keyup events that can be merged.
function isKeyUpMergeable(event: KeyboardEvent | TKeyboardEvent['rawData']) {
    // HACK: Only 'characters' keys have 'key' of lenght 1.
    return (
        event?.key?.length === 1 ||
        event?.key === 'Alt' ||
        event?.key === 'Backspace' ||
        event?.key === 'CapsLock' ||
        event?.key === 'Control' ||
        event?.key === 'Shift' ||
        event?.key === 'ArrowDown' ||
        event?.key === 'ArrowLeft' ||
        event?.key === 'ArrowRight' ||
        event?.key === 'ArrowUp'
    );
}

export default Recorder;
