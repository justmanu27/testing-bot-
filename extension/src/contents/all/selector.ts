interface SelectorsType {
    validCssClasses: (element: Element) => string[] | null;
    tagChildCount: (parent: Element | ShadowRoot, targetChild: Element) => number;
    generateQuery: (
        element: Element,
        config?: { ignoreId?: boolean; ignoreClasses?: boolean },
    ) => string;
    getElementQueries: (element: Element) => string[];
    getElementPath: (mainElement: Element) => { shadowed: boolean; selectors: string[] }[];
    getElementByPath: (path: ElementPath) => Promise<Element | null | undefined>;
    _escapeIdSelector: (selector: string) => string;
    _waitForElement: (
        selector: string,
        timeout: number,
        root: Document | ShadowRoot,
    ) => Promise<Element | null>;
}

const Selectors: SelectorsType = {
    validCssClasses(element) {
        try {
            if (!element.classList || element.classList.length === 0) {
                return null;
            }

            const validList = [];
            for (let i = 0; i < element.classList.length; i++) {
                // eslint-disable-next-line unicorn/better-regex
                if (/^[_a-zA-Z]+[_\-a-zA-Z0-9]*$/.test(element.classList[i])) {
                    validList.push(element.classList[i]);
                }
            }

            if (validList.length === 0) {
                return null;
            }

            return validList;
        } catch (error) {
            // Do nothing (except print error).
            console.error(error);
        }

        return null;
    },

    tagChildCount(parent, targetChild) {
        let count = 0;
        const children = parent.childNodes || []; // Works for both Element and ShadowRoot

        for (const child of children) {
            if (child instanceof Element && child.tagName === targetChild.tagName) {
                count++;
                if (child === targetChild) {
                    return count;
                }
            }
        }
        return count;
    },

    // RFE: We could also use some attributes (like "aria-label", "title" or "is") to identify elements.
    // The "config" object can define flags 'ignoreId' and 'ignoreClasses' (which are useful on sites that
    // generate IDs and/or CSS classed dynamically, which means that their values will change on each reload).
    generateQuery(element, config = {}) {
        const elementRoot = element.getRootNode();
        const tagName = element.tagName.toLowerCase();

        // If element is the root of the document, then tag name is enough.
        if (tagName === 'body') {
            return tagName;
        }

        // ID selector - use CSS.escape to handle special characters like colons in React-generated IDs (e.g., ":r5:")
        if (element.id && !config.ignoreId) {
            return `#${CSS.escape(element.id)}`;
        }

        // Tag + Classes selector (if unique within the document).
        const cssClasses = config.ignoreClasses ? null : Selectors.validCssClasses(element);
        const tagAndClassesSelector = tagName + (cssClasses ? `.${cssClasses.join('.')}` : '');
        if (
            elementRoot instanceof Element &&
            elementRoot.querySelectorAll(tagAndClassesSelector).length === 1
        ) {
            return tagAndClassesSelector;
        }

        if (element.parentElement) {
            const elementParent = element.parentElement;
            const parentSelector = Selectors.generateQuery(elementParent, config);

            // Tag + Classes selector (if unique within the parent).
            const parentAndTagAndClassesSelector = `${parentSelector} > ${tagAndClassesSelector}`;
            if (
                parentSelector &&
                document.querySelectorAll(parentAndTagAndClassesSelector).length === 1
            ) {
                return parentAndTagAndClassesSelector;
            }

            // Nth selector.
            const tagCount = Selectors.tagChildCount(elementParent, element);
            const nthSelector = `${tagName}:nth-of-type(${tagCount})`;
            return parentSelector ? `${parentSelector} > ${nthSelector}` : nthSelector;
        } else if (elementRoot instanceof Element) {
            // If don't has parent element, we can assume that's on a shadow DOM.
            const tagCount = Selectors.tagChildCount(elementRoot, element);
            return `${tagName}:nth-of-type(${tagCount})`;
        } else if (elementRoot instanceof ShadowRoot) {
            // Handle elements that are direct children of a shadow root
            const tagCount = Selectors.tagChildCount(elementRoot, element);
            return `${tagName}:nth-of-type(${tagCount})`;
        }

        return '';
    },

    getElementQueries(element) {
        const queries: string[] = [];
        const configs = [
            {},
            { ignoreId: true },
            { ignoreClasses: true },
            { ignoreId: true, ignoreClasses: true },
        ];

        for (const config of configs) {
            const query = Selectors.generateQuery(element, config);
            if (!queries.includes(query)) {
                queries.push(query);
            }
        }

        return queries;
    },

    // CAVEAT: This function is need to handle the case in which the element is inside one or more "shadow DOM".
    // If the element isn't inside a "shadow DOM" then the returned array will have a length of 1.
    getElementPath(mainElement: Element) {
        const path: ElementPath = [];

        let element: Element | undefined = mainElement;
        do {
            const rootNode: Node = element.getRootNode();
            const rootHost = rootNode instanceof ShadowRoot ? rootNode.host : undefined;

            path.unshift({
                shadowed: !!rootHost,
                selectors: Selectors.getElementQueries(element),
            });

            element = rootHost;
        } while (element !== undefined);

        return path;
    },

    async getElementByPath(path) {
        let element;
        let root: Document | ShadowRoot = document;

        for (let i = 0; i < path.length; i++) {
            element = null;

            // Handle case where selectors array is empty
            if (!path[i].selectors || path[i].selectors.length === 0) {
                console.error(
                    'Bot-Replay: Path contains an entry with empty selectors array',
                    path[i],
                );
                continue;
            }

            for (let j = 0; j < path[i].selectors.length; j++) {
                try {
                    element = await Selectors._waitForElement(path[i].selectors[j], 2500, root);
                } catch (error) {
                    console.error('Bot-Replay', error);
                }

                if (element) {
                    j = path[i].selectors.length; // Element found, skip loop.
                }
            }

            if (!element) {
                i = path.length; // Element not found, skip loop and return null.
            } else if (element.shadowRoot) {
                root = element.shadowRoot;
            }
        }

        return element;
    },

    /**
     * Escapes an ID selector that may contain special CSS characters (like colons from React-generated IDs).
     * Handles selectors like "#:r5:" which need to be escaped for querySelector.
     */
    _escapeIdSelector(selector: string): string {
        // Check if this is an ID selector that might have unescaped special characters
        if (selector.startsWith('#') && !selector.includes('\\')) {
            const id = selector.slice(1);
            // Check if the ID contains characters that need escaping (colons, brackets, etc.)
            // React/MUI often generate IDs like ":r5:", ":r6:" etc.
            if (/[:#.\[\]()>~+*|^$=!]/.test(id)) {
                return `#${CSS.escape(id)}`;
            }
        }
        return selector;
    },

    /**
     * Gets a reference for a element given a selector.
     * If the element isn't available, it will wait until the element appears or until a timeout expires.
     */
    _waitForElement(selector: string, timeout = 100, root: Document | ShadowRoot = document) {
        return new Promise((resolve) => {
            // Handle empty selector gracefully
            if (!selector || selector.trim() === '') {
                console.error('Bot-Replay: Empty selector provided to _waitForElement');
                return resolve(null);
            }

            // Escape ID selectors that may have special characters (e.g., React-generated IDs like ":r5:")
            const escapedSelector = Selectors._escapeIdSelector(selector);

            try {
                if (root.querySelector(escapedSelector)) {
                    return resolve(root.querySelector<HTMLElement>(escapedSelector));
                }
            } catch (error) {
                console.error(
                    'Bot-Replay: Invalid selector after escaping',
                    escapedSelector,
                    error,
                );
                return resolve(null);
            }

            const observer = new MutationObserver(() => {
                try {
                    if (root.querySelector(escapedSelector)) {
                        resolve(root.querySelector<HTMLElement>(escapedSelector));
                        observer.disconnect();
                    }
                } catch {
                    // Selector still invalid, ignore
                }
            });

            if (timeout) {
                setTimeout(() => {
                    observer.disconnect();
                    resolve(null);
                }, timeout);
            }

            const observeContainer = document.body;
            observer.observe(observeContainer, {
                childList: true,
                subtree: true,
            });
        });
    },
};

export default Selectors;
