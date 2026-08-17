import { JSDOM } from "jsdom";
import { Page } from "puppeteer-core";
import {
  ReplayEvent,
  MutationReplayEvent,
  KeyboardReplayEvent,
  ElementPath,
  ReplayData,
  WaitResult,
  Suite,
} from "../types/index.js";
import { takeScreenshot } from "./browser.js";

// DOM
const window = new JSDOM().window;
const DOMParser = window.DOMParser;
const NodeFilter = window.NodeFilter;

export class EmptyPageError extends Error {
  constructor(message: string | object) {
    super(typeof message === "string" ? message : JSON.stringify(message));
    this.name = "EmptyPageError";
  }
}

export class ConnectionRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConnectionRefusedError";
  }
}

/**
 * Log an alert message.
 * NOTE: Logging integration was removed. Add your own notification integration here if needed.
 * To add notifications (e.g., Slack, Discord, email), implement your logic here.
 */
export async function sendAlert(message: string): Promise<void> {
  console.error(`[ALERT] ${message}`);
}

export async function playReplayJson(
  page: Page,
  replayData: ReplayData,
  isAuthReplay: boolean,
  suite: Suite,
): Promise<{ elapsedWaitTime: number[]; successRate: number; screenshots: Buffer[] }> {
  const startTime = Date.now();
  let elapsedWaitTime: number[] = [];
  let screenshots: Buffer[] = [];

  const idleTimeoutSeconds = suite.idle_timeout_seconds || 10;
  const totalTimeoutSeconds = suite.total_timeout_seconds || 45;

  // Run steps.
  let successfulSteps = 0;
  let currentEvent = 0;
  let hasBeenKeyUp = false;

  for (let event of replayData.events) {
    if (event.type === "mutation") {
      // skip mutation events for auth replays
      if (!isAuthReplay) {
        const isFirstEvent = replayData.events.indexOf(event) === 0;
        const result = await waitForMutations(page, event, isFirstEvent, idleTimeoutSeconds, totalTimeoutSeconds);

        // if there has been a keyup event so far, add to the elapsedWaitTime
        if (hasBeenKeyUp) {
          elapsedWaitTime.push(result.elapsedTime);
        }
      }
      ++successfulSteps;
    } else if (event.elementPath) {
      const selector = await getElementSelectorByPath(page, event.elementPath);
      if (selector) {
        // if the current action is a keyup (and not in auth) take screenshot
        if (event.type === "keyup" && !isAuthReplay) {
          const screenshot = await takeScreenshot(page);
          screenshots.push(screenshot);
        }

        // reproduce the action
        const result = await reproduceAction(page, selector, event, isAuthReplay);
        if (result.success) {
          ++successfulSteps;
        }
      }
    }
    currentEvent++;
    if (event.type === "keyup") {
      hasBeenKeyUp = true;
      if (!isAuthReplay) {
        console.log(`[LOG] Sent message: `, event.content);
      }
    }
  }

  // Wait until page stops being updated (to avoid missing the responses for the last question).
  const lastWaitResult = await waitUntilChangesStops(page, idleTimeoutSeconds, totalTimeoutSeconds);
  // add the last wait result to the last item in the elapsedWaitTime array
  if (elapsedWaitTime.length > 0) {
    elapsedWaitTime[elapsedWaitTime.length - 1] += lastWaitResult.elapsedTime;
  } else {
    elapsedWaitTime.push(lastWaitResult.elapsedTime);
  }

  // Take final screenshot
  const finalScreenshot = await takeScreenshot(page);
  screenshots.push(finalScreenshot);

  // Calculate success rate
  const successRate = Math.round((100 * successfulSteps) / replayData.events.length);
  return { elapsedWaitTime, successRate, screenshots };
}

async function getElementSelectorByPath(page: Page, elementPath: ElementPath[]): Promise<string | null> {
  let preffix = "";

  for (let i = 0; i < elementPath.length; i++) {
    const isLast = i === elementPath.length - 1;

    // For all iterations except the last one, return the selector that works, so we used to build the full path for the element.
    const result = await getElementValidSelector(page, elementPath[i].selectors, preffix);

    if (!result) {
      return null;
    } else if (isLast) {
      return `${preffix}${result}`;
    } else {
      // Use the deep descent combinator to query elements inside the shadow DOM.
      // REF: https://pptr.dev/guides/page-interactions#querying-elements-in-shadow-dom
      preffix = `${preffix}${result} >>> `;
    }
  }

  return null;
}

async function getElementValidSelector(
  page: Page,
  selectors: string[],
  preffix: string = "",
  retry: number = 10,
): Promise<string | null> {
  for (let selector of selectors) {
    try {
      const element = await page.$(preffix + selector);
      if (element) {
        return selector;
      }
    } catch (selectErr) {
      // Do nothing.
    }
  }

  if (retry > 0) {
    await sleep(1_000);
    return getElementValidSelector(page, selectors, preffix, --retry);
  }

  return null;
}

function getPlainTextFromHtmlText(htmlText: string): string {
  return new DOMParser().parseFromString(htmlText, "text/html").documentElement.textContent || "";
}

async function reproduceAction(
  page: Page,
  selector: string,
  event: ReplayEvent,
  isAuthReplay: boolean,
): Promise<WaitResult> {
  var success = false;
  const startTime = Date.now();

  if (event.type === "click") {
    try {
      await page.click(selector);
      success = true;
    } catch (clickErr) {
      console.log("reproduceAction", "click error", clickErr);
    }
  } else if (event.type === "keyup" || event.type === "keydown") {
    try {
      const isEnterKey = event.rawData?.key === "Enter";

      await page.focus(selector);
      if (isEnterKey) {
        await page.keyboard.press("Enter");
      } else {
        const contentEditable = await page.$eval(selector, (elem: Element) => elem?.getAttribute("contenteditable"));
        const isContentEditable = typeof contentEditable === "string" && contentEditable.toLowerCase() === "true";

        // Note that the content will normally be an HTML paragraph when coming from an element with "contenteditable".
        const content = isContentEditable ? getPlainTextFromHtmlText(event.content || "") : event.content || "";
        await page.type(selector, content, { delay: 80 });

        // Just in case, manually update the inner content of "contenteditable" elements.
        if (isContentEditable) {
          await page.$eval(
            selector,
            (elem: Element, newInnerHtml: string) => {
              if (elem instanceof HTMLElement) {
                elem.innerHTML = newInnerHtml;
              }
            },
            event.content || "",
          );
        }
      }

      success = true;
    } catch (keyErr) {
      console.log("reproduceAction", "key error", keyErr);
    }
  }

  const elapsedTime = Date.now() - startTime;
  return { success, elapsedTime };
}

function sleep(time: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, time));
}

async function waitForMutations(
  page: Page,
  event: MutationReplayEvent,
  isFirstEvent: boolean,
  idleTimeoutSeconds: number,
  totalTimeoutSeconds: number,
  retry: number = 2,
): Promise<WaitResult> {
  var success = true;
  try {
    const { waitingTime } = await page.evaluate(
      (
        deltaSum: number | undefined,
        isFirstStep: boolean | undefined,
        idleTimeoutSeconds: number,
        totalTimeoutSeconds: number,
      ) => {
        return new Promise<{ waitingTime: number }>((callback) => {
          let waitStart = Date.now();
          let waitEnd = Date.now();
          let mutationTimeout: NodeJS.Timeout;

          function restartMutationTimeout() {
            clearTimeout(mutationTimeout);
            mutationTimeout = setTimeout(
              () => {
                disconnectAllObservers();
                clearTimeout(maximumTimeout);
                finishWaiting();
              },
              Math.max((deltaSum || 0) * 2, idleTimeoutSeconds * 1000),
            );
          }

          function finishWaiting() {
            const waitingTime = isFirstStep ? 0 : waitEnd - waitStart;
            callback({ waitingTime });
          }

          const observer = new MutationObserver(() => {
            waitEnd = Date.now();
            restartMutationTimeout();
          });

          const shadowObservers: MutationObserver[] = [];

          function disconnectAllObservers() {
            observer.disconnect();
            shadowObservers.forEach((o) => o.disconnect());
          }

          function observeShadowRoots(root: Element) {
            const shadowRoot = root.shadowRoot;
            if (shadowRoot) {
              const shadowObserver = new MutationObserver(() => {
                waitEnd = Date.now();
                restartMutationTimeout();
              });
              shadowObserver.observe(shadowRoot, {
                attributes: false,
                childList: true,
                subtree: true,
              });
              shadowObservers.push(shadowObserver);
              shadowRoot.querySelectorAll("*").forEach(observeShadowRoots);
            }
            if (root.children) {
              Array.from(root.children).forEach(observeShadowRoots);
            }
          }

          restartMutationTimeout();

          const maximumTimeout = setTimeout(
            () => {
              disconnectAllObservers();
              waitEnd = Date.now();
              clearTimeout(mutationTimeout);
              finishWaiting();
            },
            Math.max((deltaSum || 0) * 5, totalTimeoutSeconds * 1000),
          );

          observer.observe(document.body, {
            attributes: false,
            childList: true,
            subtree: true,
          });

          observeShadowRoots(document.body);

          const rootObserver = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
              if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
                mutation.addedNodes.forEach((node) => {
                  if (node instanceof Element) {
                    observeShadowRoots(node);
                  }
                });
              }
            }
          });

          rootObserver.observe(document.body, {
            childList: true,
            subtree: true,
          });

          shadowObservers.push(rootObserver);
        });
      },
      event.deltaSum,
      isFirstEvent,
      idleTimeoutSeconds,
      totalTimeoutSeconds,
    );

    return { success, elapsedTime: waitingTime };
  } catch (mutErr) {
    if (mutErr instanceof Error && mutErr.message.toLowerCase().includes("execution context was destroyed")) {
      // Page navigation detected - this is expected during replays
      return { success: true, elapsedTime: 0 };
    }

    if (retry > 0) {
      return waitForMutations(page, event, isFirstEvent, idleTimeoutSeconds, totalTimeoutSeconds, --retry);
    }

    console.error("Error waiting for mutations: ", mutErr);

    success = false;
    return { success, elapsedTime: 0 };
  }
}

async function waitUntilChangesStops(
  page: Page,
  idleTimeoutSeconds: number,
  totalTimeoutSeconds: number,
  retry: number = 2,
): Promise<WaitResult> {
  var success = true;
  try {
    const { waitingTime } = await page.evaluate(
      (idleTimeoutSeconds: number, totalTimeoutSeconds: number) => {
        return new Promise<{ count: number; waitingTime: number }>((callback) => {
          if (!document || !document.body) {
            callback({ count: 0, waitingTime: 0 });
            return;
          }

          let count = 0;
          let waitStart = Date.now();
          let waitEnd = Date.now();
          let mutationTimeout: NodeJS.Timeout;

          function restartMutationTimeout() {
            clearTimeout(mutationTimeout);
            mutationTimeout = setTimeout(() => {
              disconnectAllObservers();
              clearTimeout(maximumTimeout);
              finishWaiting(count);
            }, idleTimeoutSeconds * 1000);
          }

          function finishWaiting(count: number) {
            const waitingTime = waitEnd - waitStart;
            callback({ count, waitingTime });
          }

          const observer = new MutationObserver(() => {
            count++;
            waitEnd = Date.now();
            restartMutationTimeout();
          });

          const shadowObservers: MutationObserver[] = [];

          function disconnectAllObservers() {
            observer.disconnect();
            shadowObservers.forEach((o) => o.disconnect());
          }

          function observeShadowRoots(root: Element) {
            const shadowRoot = root.shadowRoot;
            if (shadowRoot) {
              const shadowObserver = new MutationObserver(() => {
                count++;
                waitEnd = Date.now();
                restartMutationTimeout();
              });
              shadowObserver.observe(shadowRoot, {
                attributes: true,
                childList: true,
                subtree: true,
              });
              shadowObservers.push(shadowObserver);
              shadowRoot.querySelectorAll("*").forEach(observeShadowRoots);
            }
            if (root.children) {
              Array.from(root.children).forEach(observeShadowRoots);
            }
          }

          restartMutationTimeout();

          const maximumTimeout = setTimeout(() => {
            disconnectAllObservers();
            waitEnd = Date.now();
            clearTimeout(mutationTimeout);
            finishWaiting(count);
          }, totalTimeoutSeconds * 1000);

          try {
            observer.observe(document.body, {
              attributes: true,
              childList: true,
              subtree: true,
            });

            observeShadowRoots(document.body);

            const rootObserver = new MutationObserver((mutations) => {
              for (const mutation of mutations) {
                if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
                  mutation.addedNodes.forEach((node) => {
                    if (node instanceof Element) {
                      observeShadowRoots(node);
                    }
                  });
                }
              }
            });

            rootObserver.observe(document.body, {
              childList: true,
              subtree: true,
            });

            shadowObservers.push(rootObserver);
          } catch (error) {
            console.error("Failed to observe document.body:", error);
            callback({ count: 0, waitingTime: 0 });
          }
        });
      },
      idleTimeoutSeconds,
      totalTimeoutSeconds,
    );

    return { success, elapsedTime: waitingTime };
  } catch (mutErr) {
    if (mutErr instanceof Error && mutErr.message.toLowerCase().includes("execution context was destroyed")) {
      // Page navigation detected - this is expected during replays
      return { success: true, elapsedTime: 0 };
    }

    if (retry > 0) {
      return waitUntilChangesStops(page, idleTimeoutSeconds, totalTimeoutSeconds, --retry);
    }

    console.error("Error waiting for mutations: ", mutErr);

    success = false;
    return { success, elapsedTime: 0 };
  }
}

export async function waitTillHTMLRendered(
  page: Page,
  maxWaitTime: number = 30_000,
  stabilityDuration: number = 3_000,
): Promise<void> {
  try {
    return await page.evaluate(
      ({ maxWaitTime, stabilityDuration }) => {
        return new Promise<void>((resolve) => {
          let timeoutId: NodeJS.Timeout;
          let maxWaitTimeoutId: NodeJS.Timeout;

          // Function to wait for body to be available
          function waitForBody() {
            if (document.body) {
              startObserver();
            } else {
              // Check again in 100ms
              setTimeout(waitForBody, 100);
            }
          }

          function startObserver() {
            const observer = new MutationObserver(() => {
              // Clear the existing timeout
              clearTimeout(timeoutId);

              // Set a new timeout - if no mutations occur for stabilityDuration, resolve
              timeoutId = setTimeout(() => {
                disconnectAllObservers();
                clearTimeout(maxWaitTimeoutId);
                resolve();
              }, stabilityDuration);
            });

            // Track shadow DOM observers separately
            const shadowObservers: MutationObserver[] = [];

            // Function to disconnect all observers
            function disconnectAllObservers() {
              observer.disconnect();
              shadowObservers.forEach((o) => o.disconnect());
            }

            // Function to observe shadow roots recursively
            function observeShadowRoots(root: Element) {
              // Check if element has shadow root
              const shadowRoot = root.shadowRoot;
              if (shadowRoot) {
                // Create observer for this shadow root
                const shadowObserver = new MutationObserver(() => {
                  // Clear the existing timeout
                  clearTimeout(timeoutId);

                  // Set a new timeout - if no mutations occur for stabilityDuration, resolve
                  timeoutId = setTimeout(() => {
                    disconnectAllObservers();
                    clearTimeout(maxWaitTimeoutId);
                    resolve();
                  }, stabilityDuration);
                });

                // Observe the shadow root
                shadowObserver.observe(shadowRoot, {
                  childList: true,
                  subtree: true,
                  attributes: true,
                  characterData: true,
                });

                shadowObservers.push(shadowObserver);

                // Look for elements within this shadow root that might have their own shadow roots
                shadowRoot.querySelectorAll("*").forEach(observeShadowRoots);
              }

              // Check children in light DOM
              if (root.children) {
                Array.from(root.children).forEach(observeShadowRoots);
              }
            }

            // Start observing
            observer.observe(document.body, {
              childList: true,
              subtree: true,
              attributes: true,
              characterData: true,
            });

            // Also observe shadow roots
            observeShadowRoots(document.body);

            // Create observer for new shadow roots
            const rootObserver = new MutationObserver((mutations) => {
              for (const mutation of mutations) {
                if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
                  mutation.addedNodes.forEach((node) => {
                    if (node instanceof Element) {
                      observeShadowRoots(node);
                    }
                  });
                }
              }
            });

            // Observe the document for new elements that might contain shadow roots
            rootObserver.observe(document.body, {
              childList: true,
              subtree: true,
            });

            shadowObservers.push(rootObserver);

            // Initial check in case there are no mutations
            timeoutId = setTimeout(() => {
              disconnectAllObservers();
              clearTimeout(maxWaitTimeoutId);
              resolve();
            }, stabilityDuration);
          }

          // Set maximum wait time
          maxWaitTimeoutId = setTimeout(() => {
            resolve();
          }, maxWaitTime);

          // Start waiting for body
          waitForBody();
        });
      },
      { maxWaitTime, stabilityDuration },
    );
  } catch (err) {
    // Check if error is due to execution context destruction (navigation)
    if (err instanceof Error && err.message.toLowerCase().includes("execution context was destroyed")) {
      // Page navigation detected - this is expected
      return;
    } else {
      console.error("Error waiting for HTML to be rendered: ", err);
      throw err;
    }
  }
}

export async function getConversationHTML(page: Page): Promise<string> {
  return await page.evaluate(() => {
    // Create a deep clone of the document to work with
    const clone = document.documentElement.cloneNode(true) as HTMLElement;

    // Process all shadow roots in the original DOM and add them to our clone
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

    // Process shadow roots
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
        "img, svg, style, script, noscript, iframe, input, video, nav, template, footer, label, aside, header",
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
          (node) => node.nodeType === node.TEXT_NODE && node?.textContent?.trim() !== "",
        );
        if (children.length === 1 && textNodes.length === 0 && !e.hasAttribute("data-shadow-host")) {
          e.replaceWith(children[0]);
          flatten = true;
          return;
        }
      });
    }

    if (!doc.documentElement) {
      throw new Error(`The page was empty and no HTML could be retrieved`);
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
  });
}
