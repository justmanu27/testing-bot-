import Browser, { storage } from "webextension-polyfill";

// ----- DOM parsing ----- //

/**
 * Extracts the conversation text from the page.
 */
export function getConversationHTML() {
  // Create a deep clone of the document to work with
  const clone = document.documentElement.cloneNode(true) as HTMLElement;

  // Process all shadow roots in the original DOM and add them to our clone
  processShadowRoots(document.documentElement, clone);

  // Now create a document from our enhanced clone
  const parser = new DOMParser();
  const doc = parser.parseFromString(clone.outerHTML, "text/html");

  // Remove head of DOM.
  const head = doc.querySelector("head");
  if (head) {
    head.remove();
  }

  // Remove all extra elements.
  doc
    .querySelectorAll(
      "img, svg, style, script, noscript, iframe, input, video, nav, template, footer, label, aside, header"
    )
    .forEach((e) => {
      e.remove();
    });

  // Remove all comments.
  const nodeIterator = doc.createNodeIterator(doc, NodeFilter.SHOW_COMMENT);
  let currentNode;
  // eslint-disable-next-line no-cond-assign
  while ((currentNode = nodeIterator.nextNode())) {
    // eslint-disable-next-line unicorn/prefer-dom-node-remove
    currentNode.parentNode?.removeChild(currentNode);
  }

  // Remove all hidden and empty elements (and bottest.ai elements)
  Array.from(doc.querySelectorAll("*")).forEach((e) => {
    const style = e.getAttribute("style");

    if (
      (style && (style.includes("display: none") || style.includes("visibility: hidden"))) ||
      e.innerHTML.trim() === "" ||
      e.getAttribute("id")?.startsWith("bottest")
    ) {
      e.remove();
    }
  });

  // Then, remove all unneeded attributes from all elements.
  const neededAttributes = ["id", "data-shadow-host", "href"];
  doc.querySelectorAll("*").forEach((e) => {
    [...e.attributes].forEach((attr) => {
      if (!neededAttributes.includes(attr.name)) {
        e.removeAttribute(attr.name);
      }
    });
  });

  // Remove empty divs
  doc.querySelectorAll("*").forEach((e) => {
    const children = e.children;
    if (children.length === 0 && e.textContent?.trim() === "") {
      e.remove();
      return;
    }
  });

  // Flatten all divs
  let flatten = true;
  while (flatten) {
    flatten = false;
    doc.querySelectorAll("*").forEach((e) => {
      const children = e.children;
      const textNodes = Array.from(e.childNodes).filter(
        (node) => node.nodeType === node.TEXT_NODE && node?.textContent?.trim() !== ""
      );
      if (children.length === 1 && textNodes.length === 0 && !e.hasAttribute("data-shadow-host")) {
        e.replaceWith(children[0]);
        flatten = true;
        return;
      }
    });
  }

  // Get the resulting HTML and remove extra whitespace/newlines
  let domContent = doc.documentElement.innerHTML;

  // Remove empty lines
  domContent = domContent.replace(/^\s*[\r\n]/gm, "");
  // Remove spaces between tags
  domContent = domContent.replace(/>\s+</g, "><");
  // Remove leading and trailing whitespace from the entire content
  domContent = domContent.trim();
  // Remove extra spaces within the content
  domContent = domContent.replace(/\s+/g, " ");

  return domContent;
}

/**
 * Recursively process the DOM and extract shadow root content
 * @param sourceElement The source element to check for shadow root
 * @param targetElement The corresponding target element to add shadow content to
 */
function processShadowRoots(sourceElement: Element, targetElement: Element) {
  // Check if this element has a shadow root
  const shadowRoot = sourceElement.shadowRoot;
  if (shadowRoot) {
    // Create a container for shadow content
    const shadowContainer = document.createElement("div");
    shadowContainer.setAttribute("data-shadow-host", sourceElement.tagName.toLowerCase());

    // Clone the shadow root content
    Array.from(shadowRoot.childNodes).forEach((child) => {
      shadowContainer.appendChild(child.cloneNode(true));
    });

    // Add the shadow content to our target element
    targetElement.appendChild(shadowContainer);
  }

  // Process child elements recursively
  const sourceChildren = Array.from(sourceElement.children);
  const targetChildren = Array.from(targetElement.children);

  for (let i = 0; i < Math.min(sourceChildren.length, targetChildren.length); i++) {
    processShadowRoots(sourceChildren[i], targetChildren[i]);
  }
}

// ----- Overlays ----- //

// REQ: This value should match the one used on "main.css" to style the '.overlay' class.
const OVERLAY_ID = "bottest";

/**
 * Shows an overlay over all the screen, to prevent the user from interacting with the page
 * while a test is being run.
 */
export function showOverlay() {
  if (document.getElementById(OVERLAY_ID)) {
    return;
  }

  const overlay = document.createElement("div");
  overlay.className = "overlay";
  overlay.id = OVERLAY_ID;
  document.body.append(overlay);
  document.body.setAttribute("inert", "");

  showOverlayLabel(overlay);
}

/**
 * Shows an overlay over all the screen, and set a timer to redraw the overlay (in case it's removed)
 */
export function showOverlayAndRedrawIfNeed() {
  showOverlay();
  setInterval(showOverlay, 500);
}

/**
 * Shows a label, indicating that a test is playing, inside the overlay.
 */
function showOverlayLabel(overlayElement: HTMLElement) {
  // Create and append the font link to the head
  const fontLink = document.createElement("link");
  fontLink.href = "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap";
  fontLink.rel = "stylesheet";
  document.head.appendChild(fontLink);

  const overlayLabel = document.createElement("div");
  overlayLabel.className = "overlay-label";
  overlayLabel.id = "bottest-label";
  const text = document.createTextNode("The Test is currently running... Please wait for it to finish.");
  overlayLabel.appendChild(text);

  overlayElement.append(overlayLabel);
}

export function overlayFinishReplaying() {
  const label = document.getElementById("bottest-label");
  const overlay = document.getElementById(OVERLAY_ID);

  if (label && overlay) {
    label.remove();

    const newLabel = document.createElement("div");
    newLabel.className = "overlay-label";
    newLabel.id = "bottest-label";
    const text = document.createTextNode(
      "The Test has finished running and the tab can be safely closed. You can open the extension to see the results of your Test."
    );
    overlay.appendChild(newLabel);
    newLabel.appendChild(text);
  }
}

// REQ: This value should match the one used on "main.css" to style the panel.
const RECORD_PANEL_ID = "bottest_recordPanel";

export const STOP_BUTTON_ID = "bottest_extension-overlay_stop-btn";
export const CANCEL_BUTTON_ID = "bottest_extension-overlay_cancel-btn";

/**
 * Shows a panel on the screen, with buttons 'Stop recording' and 'Cancel'.
 *
 * @param onStopRecord {Function} - Handler for click actions on the 'Stop recording' button.
 * @param onCancel {Function} - Handler for click actions on the 'Cancel' button.
 */
export function showRecordPanel(onStopRecord: Function, onCancel: Function) {
  // Create and append the font link to the head
  const fontLink = document.createElement("link");
  fontLink.href = "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap";
  fontLink.rel = "stylesheet";
  fontLink.type = "text/css";
  fontLink.crossOrigin = "anonymous";
  document.head.appendChild(fontLink);

  // Create wrapper div
  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "50%";
  wrapper.style.top = "10px";
  wrapper.style.transform = "translateX(-50%)";
  wrapper.style.zIndex = "2147483647";
  wrapper.style.cursor = "grab";
  document.body.append(wrapper);

  const mainPanel = document.createElement("div");
  mainPanel.id = "bottest_recordPanel";
  wrapper.appendChild(mainPanel);

  const stopBtn = document.createElement("button");
  stopBtn.id = STOP_BUTTON_ID;
  stopBtn.className = "bottest-stop";
  stopBtn.addEventListener("click", (evt) => {
    evt.stopPropagation();
    onStopRecord();
  });
  const stopLabel = document.createTextNode("Stop recording");
  stopBtn.appendChild(stopLabel);
  mainPanel.appendChild(stopBtn);

  const logoSpan = document.createElement("span");
  logoSpan.className = "bottest-logo";
  mainPanel.appendChild(logoSpan);

  const cancelBtn = document.createElement("button");
  cancelBtn.id = CANCEL_BUTTON_ID;
  cancelBtn.className = "bottest-cancel";
  cancelBtn.addEventListener("click", (evt) => {
    evt.stopPropagation();
    onCancel();
  });
  const cancelLabel = document.createTextNode("Cancel");
  cancelBtn.appendChild(cancelLabel);
  mainPanel.appendChild(cancelBtn);

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  const handleMouseDown = (e: MouseEvent) => {
    if (e.target === mainPanel || e.target === logoSpan) {
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;

      const rect = wrapper.getBoundingClientRect();
      startLeft = rect.left;
      startTop = rect.top;

      wrapper.style.transform = "none";
      wrapper.style.left = `${startLeft}px`;
      wrapper.style.top = `${startTop}px`;
      wrapper.style.cursor = "grabbing";

      e.preventDefault();
    }
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    wrapper.style.left = `${startLeft + dx}px`;
    wrapper.style.top = `${startTop + dy}px`;
  };

  const handleMouseUp = () => {
    if (isDragging) {
      isDragging = false;
      wrapper.style.cursor = "grab";
    }
  };

  wrapper.addEventListener("mousedown", handleMouseDown);
  document.addEventListener("mousemove", handleMouseMove);
  document.addEventListener("mouseup", handleMouseUp);
  document.addEventListener("mouseleave", handleMouseUp);
}

/**
 * Show text that tells the user to re-open the extension to save the test.
 */
export function reOpenToSavePanel() {
  const newPanel = document.createElement("div");
  newPanel.id = "bottest_savePanel";
  newPanel.className = "overlay";
  document.body.append(newPanel);

  const label = document.createElement("div");
  label.className = "overlay-label";
  newPanel.appendChild(label);

  const message = document.createElement("div");
  message.textContent = "Re-open the extension to save your Test";
  label.appendChild(message);

  const arrow = document.createElement("div");
  arrow.className = "overlay-arrow";
  arrow.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-corner-right-up"><polyline points="10 9 15 4 20 9"/><path d="M4 20h7a4 4 0 0 0 4-4V4"/></svg>`;
  label.appendChild(arrow);
}

/**
 * Show text that tells the user to go back to application
 */
export function finishLoginRecordingOverlay() {
  const newPanel = document.createElement("div");
  newPanel.id = "bottest_savePanel";
  newPanel.className = "overlay";
  document.body.append(newPanel);

  const label = document.createElement("div");
  label.className = "overlay-label";
  newPanel.appendChild(label);

  const message = document.createElement("div");
  message.textContent = "Recording complete. You've successfully set up your Auto-Login. You can now close this tab.";
  label.appendChild(message);
}

/**
 * Removes the panel.
 */
export function removeRecordPanel() {
  const mainPanel = document.getElementById(RECORD_PANEL_ID);
  if (mainPanel) {
    mainPanel.remove();
  }
}

export function removeReOpenPanel() {
  const savePanel = document.getElementById("bottest_savePanel");
  if (savePanel) {
    savePanel.remove();
  }
}

// ----- Miscellaneous ----- //

// RFE: This should be an enum.
export const Status = {
  RECORDING: "recording",
  RECORD_COMPLETE: "recordComplete",
  PLAYING: "playing",
  STOPPED_RECORDING: "stoppedRecording",
  STOPPED_PLAYING: "stoppedPlaying",
  IDLE: "idle",
};

export enum RecordingTypes {
  LOGIN = "login",
  TEST = "test",
}

// ----- Current state ----- //

export type RecordState = {
  environmentId: string | null;
  initialURL: string;
  recording: RecordedEvent[];
  type: RecordingTypes;
};

export type PlayState = {
  accumulatedWaitingTime: number[];
  notFoundCount: number;
  step: number;
};

// REQ: For now, only supported status are 'recording' and 'playing'.
export type CurrentState = {
  status: string;
  data: RecordState | PlayState;
  tabId: number;
};

// REQ: Remember the tab id since it's used frequently when playing or recording.
let currentTabIdCache = 0;
export function getCurrentTabId(): Promise<number> {
  if (currentTabIdCache !== 0) {
    return Promise.resolve(currentTabIdCache);
  }

  // CAVEAT: The only way for the content script for knowing his tab ID is to ask it to the background script.
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "getMyTabId" }, (tabId: number) => {
      currentTabIdCache = tabId;
      resolve(tabId);
    });
  });
}

export async function getCurrentState(): Promise<CurrentState | null> {
  const tabId = await getCurrentTabId();
  const statesDict = (await storage.local.get("bottest_tabsCurrentState"))?.bottest_tabsCurrentState;

  if (statesDict && statesDict[tabId]) {
    return statesDict[tabId] as CurrentState;
  }

  return null;
}

export async function clearCurrentState() {
  const tabId = await getCurrentTabId();
  const statesDict = (await storage.local.get("bottest_tabsCurrentState"))?.bottest_tabsCurrentState;

  if (statesDict && statesDict[tabId]) {
    delete statesDict[tabId];
    await storage.local.set({ bottest_tabsCurrentState: statesDict });
    return true;
  }

  return false;
}

export async function saveCurrentState(data: PlayState | RecordState) {
  const tabId = await getCurrentTabId();

  const isPlaying = "step" in data;
  const tabState: CurrentState = {
    tabId,
    status: isPlaying ? Status.PLAYING : Status.RECORDING,
    data,
  };

  const statesDict = (await storage.local.get("bottest_tabsCurrentState"))?.bottest_tabsCurrentState || {};
  statesDict[tabId] = tabState;
  await storage.local.set({ bottest_tabsCurrentState: statesDict });
}

// ----- Play data ----- //

export type PlayRecordingData = {
  environment: Environment;
  events: RecordedEvent[];
  startTime: number;
  shouldRemoveAfter: boolean;
  testId?: string;
  token: string;
  variantRunId: string;
  variantTabId: string | null;
  isLogin?: boolean;
  loginId?: string;
  idleTimeout: number;
  totalTimeout: number;
};

export async function getLastPlayData(): Promise<PlayRecordingData | null> {
  const tabId = await getCurrentTabId();
  const playDataDict = (await storage.local.get("bottest_tabsLastPlayData"))?.bottest_tabsLastPlayData;

  if (playDataDict && playDataDict[tabId]) {
    return playDataDict[tabId] as PlayRecordingData;
  }

  return null;
}

export async function saveLastPlayData(playData: PlayRecordingData) {
  const tabId = await getCurrentTabId();
  const playDataDict = (await storage.local.get("bottest_tabsLastPlayData"))?.bottest_tabsLastPlayData || {};
  playDataDict[tabId] = playData;
  return storage.local.set({ bottest_tabsLastPlayData: playDataDict });
}

// ----- Detect login redirect ----- //

interface IDetectLoginRedirect {
  loginUrl: string;
  interval: ReturnType<typeof setInterval> | null;

  checkUrl(): void;
  detectRedirect(loginUrl: string): void;
}

export const DetectLoginRedirect: IDetectLoginRedirect = {
  loginUrl: "",
  interval: null,

  detectRedirect(loginUrl: string) {
    this.loginUrl = loginUrl;

    if (!this.loginUrl && this.interval !== null) {
      clearInterval(this.interval);
    } else if (this.loginUrl && this.interval === null) {
      this.interval = setInterval(this.checkUrl.bind(this), 1_000);
    }

    this.checkUrl();
  },

  checkUrl() {
    const currentUrl = window.location.href;
    if (currentUrl === this.loginUrl) {
      Browser.runtime.sendMessage({
        type: "redirectedToLogin",
      });
    }
  },
};

// ----- Wait for the tab to load ----- //

export function waitForTabToLoad(maxWaitTime = 30_000, stabilityDuration = 3_000): Promise<void> {
  return new Promise((resolve) => {
    let timeoutId: NodeJS.Timeout;
    let maxWaitTimeoutId: NodeJS.Timeout;

    // Create a mutation observer to watch for DOM changes
    const observer = new MutationObserver(() => {
      // Clear the existing timeout
      clearTimeout(timeoutId);

      // Set a new timeout - if no mutations occur for stabilityDuration, resolve
      timeoutId = setTimeout(() => {
        observer.disconnect();
        clearTimeout(maxWaitTimeoutId);
        resolve();
      }, stabilityDuration);
    });

    // Start observing
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });

    // Set maximum wait time
    maxWaitTimeoutId = setTimeout(() => {
      observer.disconnect();
      clearTimeout(timeoutId);
      resolve();
    }, maxWaitTime);

    // Initial check in case there are no mutations
    timeoutId = setTimeout(() => {
      observer.disconnect();
      clearTimeout(maxWaitTimeoutId);
      resolve();
    }, stabilityDuration);
  });
}
