// ----- Main ----- //
import Browser from "webextension-polyfill";

// REQ: this constant needs to be updated if the sites change their structure.
interface MutationType {
  OBSERVER_TARGET: string | null;
  MUTATION_TARGETS: { tagName: string; className: string }[] | null;
  getObserverTarget: () => HTMLElement;
  isMutationRelevant: (mutation: MutationRecord) => boolean;
  waitUntilChangesStops: (
    callback: (count: number, waitingTime: number) => void,
    isLogin: boolean,
    idleTimeout: number,
    totalTimeout: number
  ) => void;
  waitForMutations: (
    deltaSum: number,
    isFirstStep: boolean,
    idleTimeout: number,
    totalTimeout: number,
    callback: (count: number, waitingTime: number) => void
  ) => void;
}

const Mutation: MutationType = {
  OBSERVER_TARGET: null,
  MUTATION_TARGETS: null,

  getObserverTarget() {
    return Mutation.OBSERVER_TARGET ? document.querySelector(Mutation.OBSERVER_TARGET) || document.body : document.body;
  },

  isMutationRelevant(mutation) {
    const tagName = mutation.target instanceof HTMLElement && mutation.target.tagName;
    const className = (mutation.target instanceof HTMLElement && mutation.target.className) || "";

    return (
      !Mutation.MUTATION_TARGETS ||
      !!Mutation.MUTATION_TARGETS?.find((details) => {
        return details.tagName === tagName && className.includes(details.className);
      })
    );
  },

  // Callback function will be called:
  // - After idleTimeout seconds without a mutation
  // - After totalTimeout seconds (regardless if there are mutations occurring)
  waitUntilChangesStops(callback, isLogin, idleTimeout, totalTimeout) {
    // skip waiting for changes to stop if auth replay
    // just wait for 2 seconds
    if (isLogin) {
      setTimeout(() => {
        callback(0, 0);
        return;
      }, 2000);
    }

    Browser.runtime.sendMessage({
      type: "consoleLog",
      data: `idleTimeout: ${idleTimeout}, totalTimeout: ${totalTimeout}`,
    });

    let count = 0;
    let waitStart = Date.now();
    let waitEnd = Date.now();

    const observer = new MutationObserver(() => {
      count++;
      waitEnd = Date.now();
      restartMutationTimeout();
    });

    let mutationTimeout: NodeJS.Timeout | undefined;

    restartMutationTimeout();

    const maximumTimeout = setTimeout(() => {
      disconnectAllObservers();
      waitEnd = Date.now();
      clearTimeout(mutationTimeout);
      Browser.runtime.sendMessage({ type: "consoleLog", data: `Max Timeout Occured` });
      finishWaiting(count);
    }, totalTimeout * 1000);

    function restartMutationTimeout() {
      clearTimeout(mutationTimeout);
      mutationTimeout = setTimeout(() => {
        disconnectAllObservers();
        clearTimeout(maximumTimeout);
        finishWaiting(count);
      }, idleTimeout * 1000);
    }

    function finishWaiting(count: number) {
      const waitingTime = waitEnd - waitStart;
      Browser.runtime.sendMessage({ type: "consoleLog", data: `Adding to waiting time: ${waitingTime}ms` });
      callback(count, waitingTime);
    }

    // Track all created observers to disconnect them later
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
          count++;
          waitEnd = Date.now();
          restartMutationTimeout();
        });

        // Observe the shadow root
        shadowObserver.observe(shadowRoot, {
          attributes: true,
          childList: true,
          subtree: true,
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

    // Initial observation of main document
    observer.observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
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
  },

  // Callback function will be called:
  // - After deltaSum * 2 without a mutation (minimum idleTimeout seconds)
  // - After deltaSum * 5 if mutations are occurring (minimum totalTimeout seconds)
  waitForMutations(
    deltaSum: number,
    isFirstStep: boolean,
    idleTimeout: number,
    totalTimeout: number,
    callback: (count: number, waitingTime: number) => void
  ) {
    Browser.runtime.sendMessage({
      type: "consoleLog",
      data: `idleTimeout: ${idleTimeout}, totalTimeout: ${totalTimeout}`,
    });

    let count = 0;
    let waitStart = Date.now();
    let waitEnd = Date.now();

    const observer = new MutationObserver(() => {
      count++;
      // when mutations are observed, reset end
      waitEnd = Date.now();
      restartMutationTimeout();
    });

    let mutationTimeout: NodeJS.Timeout | undefined;

    restartMutationTimeout();

    const maximumTimeout = setTimeout(() => {
      disconnectAllObservers();
      waitEnd = Date.now();
      clearTimeout(mutationTimeout);
      Browser.runtime.sendMessage({ type: "consoleLog", data: `Max Timeout Occured` });
      finishWaiting(count);
    }, Math.max(deltaSum * 5, totalTimeout * 1000));

    function restartMutationTimeout() {
      clearTimeout(mutationTimeout);
      mutationTimeout = setTimeout(() => {
        disconnectAllObservers();
        clearTimeout(maximumTimeout);
        finishWaiting(count);
      }, Math.max(deltaSum * 2, idleTimeout * 1000));
    }

    function finishWaiting(count: number) {
      // if it's the first step, we don't want to include the waiting time
      const waitingTime = isFirstStep ? 0 : waitEnd - waitStart;
      Browser.runtime.sendMessage({ type: "consoleLog", data: `Adding to waiting time: ${waitingTime}ms` });
      callback(count, waitingTime);
    }

    // Track all created observers to disconnect them later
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
          count++;
          waitEnd = Date.now();
          restartMutationTimeout();
        });

        // Observe the shadow root
        shadowObserver.observe(shadowRoot, {
          attributes: false,
          childList: true,
          subtree: true,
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

    // Initial observation of main document
    observer.observe(Mutation.getObserverTarget(), {
      attributes: false,
      childList: true,
      subtree: true,
    });

    // Also observe shadow roots
    observeShadowRoots(Mutation.getObserverTarget());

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
    rootObserver.observe(Mutation.getObserverTarget(), {
      childList: true,
      subtree: true,
    });

    shadowObservers.push(rootObserver);
  },
};

export default Mutation;
