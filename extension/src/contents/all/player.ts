import Mutation from "./mutation";
import Selectors from "./selector";
import { clearCurrentState, saveCurrentState } from "./utils";
import Browser from "webextension-polyfill";

function getSuccessRate(recording: RecordedEvent[], notFoundCount: number) {
  const totalActions = recording.reduce((acc, event) => acc + (event.type !== "mutation" ? 1 : 0), 0);

  return 1 - Math.min(notFoundCount, totalActions) / Math.max(totalActions, 1);
}

interface PlayerType {
  isPlaying: boolean;
  lastStep: number | null;
  notFoundCount: number;
  titleIntervalId: number | null;
  play: (
    recording: RecordedEvent[],
    idleTimeout: number,
    totalTimeout: number,
    onStop?: (waitingTime: number[], successRate: number) => void,
    step?: number,
    accumulatedWaitingTime?: number[],
    isResuming?: boolean,
    notFoundCount?: number,
    isAuthReplay?: boolean
  ) => void;
  stop: () => void;
  reproduceAction: (event: TMouseEvent | TKeyboardEvent, tryAgain?: number, isAuthReplay?: boolean) => void;
  updateDocumentTitle: (step: number, stepCount: number) => void;
  waitMutations: (
    event: TMutationEvent,
    isFirstStep: boolean,
    idleTimeout: number,
    totalTimeout: number,
    callback: (count: number, waitingTime: number) => void
  ) => void;
}

const Player: PlayerType = {
  isPlaying: false,
  lastStep: null,
  notFoundCount: 0,
  titleIntervalId: null,

  play(
    recording: RecordedEvent[],
    idleTimeout: number,
    totalTimeout: number,
    onStop?: (waitingTime: number[], successRate: number) => void,
    step = 0,
    accumulatedWaitingTime = [] as number[],
    isResuming = false,
    notFoundCount = 0,
    isAuthReplay = false
  ) {
    if (step === 0 || isResuming) {
      Player.isPlaying = true;
      Player.titleIntervalId = setInterval(Player.updateDocumentTitle, 5000);
      Player.notFoundCount = notFoundCount;
    }

    // CAVEAT: If the flag is False it means that playing was stopped.
    if (!Player.isPlaying) {
      onStop?.(accumulatedWaitingTime, getSuccessRate(recording, Player.notFoundCount));
      return;
    }

    saveCurrentState({
      step,
      accumulatedWaitingTime,
      notFoundCount: Player.notFoundCount,
    });

    if (step < recording.length) {
      const event = recording[step];
      const isFirstStep = step === 0;
      Player.updateDocumentTitle(step + 1, recording.length);
      Browser.runtime.sendMessage({ type: "focusRefocusTab" });

      // for auth replay, skip mutations
      if (isAuthReplay) {
        if (event.type === "mutation") {
          Player.play(
            recording,
            idleTimeout,
            totalTimeout,
            onStop,
            step + 1,
            accumulatedWaitingTime,
            isResuming,
            notFoundCount,
            isAuthReplay
          );
          Player.lastStep = step;
        } else {
          Player.reproduceAction(event, step === 0 ? 5 : 0, isAuthReplay);
          Player.play(
            recording,
            idleTimeout,
            totalTimeout,
            onStop,
            step + 1,
            accumulatedWaitingTime,
            isResuming,
            notFoundCount,
            isAuthReplay
          );
          Player.lastStep = step;
        }
      }

      setTimeout(async () => {
        if (event.type === "mutation") {
          Player.waitMutations(event, isFirstStep, idleTimeout, totalTimeout, (_count, waitingTime) => {
            // add to wait time array if has done keyup and current is mutation
            let waitTimeArray = [...accumulatedWaitingTime];
            if (recording.slice(0, step).some((e) => e.type === "keyup") && event.type === "mutation") {
              waitTimeArray.push(waitingTime);
            }
            Browser.runtime.sendMessage({ type: "consoleLog", data: `waitingTime: ${waitTimeArray}` });

            Player.play(recording, idleTimeout, totalTimeout, onStop, step + 1, waitTimeArray, isAuthReplay);
            Player.lastStep = step;
          });
        } else {
          await Player.reproduceAction(event, step === 0 ? 5 : 0, isAuthReplay);
          Player.play(recording, idleTimeout, totalTimeout, onStop, step + 1, accumulatedWaitingTime, isAuthReplay);
          Player.lastStep = step;
        }
      }, event.delta);
    } else {
      onStop?.(accumulatedWaitingTime, getSuccessRate(recording, Player.notFoundCount));
    }
  },

  async stop() {
    if (Player.titleIntervalId) {
      clearInterval(Player.titleIntervalId);
    }
    Player.isPlaying = false;
    await clearCurrentState();
  },

  async reproduceAction(event: TMouseEvent | TKeyboardEvent, tryAgain = 0, isAuthReplay = false) {
    const element = await Selectors.getElementByPath(event.elementPath);
    if (!element) {
      if (tryAgain > 0) {
        await new Promise((resolve) => setTimeout(resolve, 3_000));
        return this.reproduceAction(event, --tryAgain, isAuthReplay);
      }

      Player.notFoundCount++;
      console.error("Bot-Replay: Element not found after retries", event.elementPath);
      return;
    }

    // Log useful information about the element for debugging
    if (element instanceof HTMLElement) {
      console.log("Bot-Replay: Found element", {
        tagName: element.tagName,
        id: element.id,
        className: element.className,
        isInShadowDOM: element.getRootNode() instanceof ShadowRoot,
        type: element instanceof HTMLInputElement ? element.type : "not-input",
        value: element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.value : "n/a",
      });
    }

    if (event.type === "click") {
      try {
        (element as HTMLElement).click();
      } catch (clickErr) {
        console.error("Bot-Replay", clickErr);
        // Try alternative click method if standard click fails
        try {
          element.dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              cancelable: true,
              view: window,
            })
          );
        } catch (dispatchErr) {
          console.error("Bot-Replay: Alternative click method failed", dispatchErr);
        }
      }
    } else if (event.type === "keyup" || event.type === "keydown") {
      try {
        const isEnterKey = event.rawData.key === "Enter";

        // Explicitly focus the element first, especially important for shadow DOM
        if (element instanceof HTMLElement) {
          try {
            element.focus();
            // Add a small delay after focus to ensure the element is ready
            await new Promise((resolve) => setTimeout(resolve, 50));
            console.log("Bot-Replay: Element focused successfully");
          } catch (focusErr) {
            console.error("Bot-Replay: Focus error", focusErr);
          }
        }

        // Update element content.
        if (!isEnterKey) {
          if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
            const oldValue = element.value;
            element.value = event.content || "";

            console.log("Bot-Replay: Set element value", {
              old: oldValue,
              new: element.value,
              expected: event.content,
              successful: element.value === event.content,
            });

            // Additionally dispatch an input event immediately after setting the value
            element.dispatchEvent(new Event("input", { bubbles: true }));
          } else if (element?.getAttribute("contenteditable") && event.content) {
            const oldContent = element.innerHTML;
            element.innerHTML = event.content;

            console.log("Bot-Replay: Set contenteditable content", {
              old: oldContent,
              new: element.innerHTML,
              expected: event.content,
            });
          }
        }

        // Trigger events.
        element.dispatchEvent(new KeyboardEvent("keydown", event.rawData));
        element.dispatchEvent(new KeyboardEvent("keypress", event.rawData));

        setTimeout(() => {
          try {
            element.dispatchEvent(new KeyboardEvent("keyup", event.rawData));

            if (!isEnterKey) {
              element.dispatchEvent(
                new Event("input", {
                  bubbles: true,
                  cancelable: true,
                })
              );

              // Also dispatch a change event which might be needed
              element.dispatchEvent(
                new Event("change", {
                  bubbles: true,
                  cancelable: true,
                })
              );
            }
          } catch (inputErr) {
            console.error("Bot-Replay", inputErr);
          }
        }, 10);
      } catch (keyErr) {
        console.error("Bot-Replay: Error in keyup/keydown handling", keyErr);
      }
    }
  },

  // HACK: The title is updated to prevent the tab from being freezed by the browser.
  // Source: https://developer.chrome.com/docs/web-platform/page-lifecycle-api.
  updateDocumentTitle(step: number, stepCount: number) {
    const loadingBase = " | Running";

    try {
      if (stepCount > 0) {
        document.title = `Replaying actions (${step}/${stepCount})`;
      } else if (
        document.title.endsWith(loadingBase) ||
        document.title.endsWith(loadingBase + ".") ||
        document.title.endsWith(loadingBase + "..")
      ) {
        document.title = `${document.title}.`;
      } else if (document.title.endsWith(loadingBase + "...")) {
        document.title = `${document.title.replace("...", "")}`;
      } else {
        document.title = `${document.title}${loadingBase}`;
      }
    } catch (err) {
      // Do nothing.
    }
  },

  waitMutations(
    event: TMutationEvent,
    isFirstStep: boolean,
    idleTimeout: number,
    totalTimeout: number,
    callback: (count: number, waitingTime: number) => void
  ) {
    Mutation.waitForMutations(event.deltaSum, isFirstStep, idleTimeout, totalTimeout, callback);
  },
};

export default Player;
