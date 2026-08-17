import Browser, { storage } from "webextension-polyfill";
import { dictionaryMutex } from "../lib/mutex";

/**
 * Gets the current active tab.
 *
 * @returns A promise with either the current tab or an object with an empty 'id' field (if the tab couln't be obtained).
 */
export async function getCurrentActiveTab(): Promise<
  Browser.Tabs.Tab | { id: null }
> {
  try {
    const [tab] = await Browser.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab || !tab.id) return { id: null };
    return tab;
  } catch (error) {
    console.log(`Failed to get an error: ${error}`);
    return { id: null };
  }
}

/**
 * Try to parses a JSON string, returning null if the value couldn't be parsed.
 *
 * @param stringObj An string representing a JSON object.
 * @returns The parsed value or 'null'.
 */
export function JSONParseSafe(stringObj: string) {
  try {
    return JSON.parse(stringObj);
  } catch {
    // JSON parsing failed - return null for invalid JSON strings
  }
  return null;
}

/**
 * Safely checks if localStorage is accessible.
 * Returns false in sandboxed iframes or other restricted contexts.
 */
function isLocalStorageAccessible(): boolean {
  try {
    const testKey = '__localStorage_test__';
    localStorage.setItem(testKey, testKey);
    localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Stores a value on the local storage.
 *
 * @param key A key identifying the value to store.
 * @param value The value to store.
 */
export function setLocalStorage(key: string, value: unknown) {
  try {
    if (isLocalStorageAccessible()) {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch (error) {
    console.warn(`Failed to set localStorage key "${key}":`, error);
  }
}

/**
 * Retrieves a value from the local storage.
 *
 * @param key A key identifying the value to retrieve.
 */
export function getLocalStorage(key: string) {
  try {
    if (isLocalStorageAccessible()) {
      return JSONParseSafe(localStorage.getItem(key) || "");
    }
  } catch (error) {
    console.warn(`Failed to get localStorage key "${key}":`, error);
  }
  return null;
}

/**
 * Safely gets an item from localStorage without throwing.
 * Returns null if localStorage is not accessible.
 *
 * @param key A key identifying the value to retrieve.
 */
export function safeLocalStorageGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Safely sets an item in localStorage without throwing.
 *
 * @param key A key identifying the value to store.
 * @param value The value to store.
 */
export function safeLocalStorageSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // localStorage not accessible in this context
  }
}

/**
 * Check if a value is a boolean.
 *
 * @param value The value to check.
 * @returns True if the value is a boolean, Fasle otherwhise.
 */
export function isTypeBoolean(value: unknown) {
  return typeof value === "boolean";
}

/**
 * Generate a random number between a give range.
 *
 * @param min The mininum value of the range.
 * @param max The maximum value of the range.
 * @returns A random number between 'min' and 'max'.
 */
export function generateRandomNumber(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generates an identifier for a tab.
 *
 * @param variantId The ID of a variant.
 * @param iteration The number of iteration.
 * @returns A tab identifier.
 */
export function generateTabId(variantId: string, iteration: number) {
  return `${variantId}-i${iteration}`;
}

/**
 * Gets the variant's id and iteration from a tab's id.
 *
 * @param tabId A tab identificator (created with 'generateTabId').
 * @returns An object with fields 'variantId' and 'iteration'.
 */
export function deconstructTabId(tabId: string) {
  return {
    variantId: tabId.split('-')[0],
    iteration: parseInt(tabId.split('-')[1].substring(1), 10)
  }
}

/**
 * Closes a tab and removes it from the tabs dictionary.
 *
 * @param tabId
 * @returns
 */
export async function safelyRemoveTab(tabId?: number) {
  if (!tabId) return;

  const tab = await Browser.tabs.get(tabId).catch(async (error) => {
    console.warn(`Failed to remove tab: ${error}`);
    await removeTabFromStorage(tabId);
  });
  if (!tab) return;

  Browser.tabs.remove(tabId);
  await removeTabFromStorage(tabId);
}

/**
 * Removes a Tab from the tabs dictionary (used to keep track of the tabs opened by the extension).
 *
 * @param tabId The ID of the tab to remove.
 */
async function removeTabFromStorage(tabId: number) {
  // Use mutex to prevent race conditions with concurrent dictionary updates
  await dictionaryMutex.runExclusive(async () => {
    const { tabsDictionary } = (await storage.local.get("tabsDictionary")) as {
      tabsDictionary: { [key: string]: Browser.Tabs.Tab };
    };

    for (const [key, value] of Object.entries(tabsDictionary)) {
      if (value.id === tabId) {
        delete tabsDictionary[key];
        await storage.local.set({ tabsDictionary });
        break;
      }
    }
  });
}
