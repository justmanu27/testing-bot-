import { vi } from 'vitest';

// Helper to create a mock storage area
const createStorageArea = () => {
  let store: Record<string, unknown> = {};
  
  return {
    get: vi.fn((keys?: string | string[] | Record<string, unknown> | null) => {
      if (!keys) {
        return Promise.resolve(store);
      }
      if (typeof keys === 'string') {
        return Promise.resolve({ [keys]: store[keys] });
      }
      if (Array.isArray(keys)) {
        const result: Record<string, unknown> = {};
        keys.forEach((key) => {
          result[key] = store[key];
        });
        return Promise.resolve(result);
      }
      // Object with default values
      const result: Record<string, unknown> = {};
      Object.keys(keys).forEach((key) => {
        result[key] = store[key] ?? keys[key];
      });
      return Promise.resolve(result);
    }),
    set: vi.fn((items: Record<string, unknown>) => {
      store = { ...store, ...items };
      return Promise.resolve();
    }),
    remove: vi.fn((keys: string | string[]) => {
      if (typeof keys === 'string') {
        delete store[keys];
      } else {
        keys.forEach((key) => delete store[key]);
      }
      return Promise.resolve();
    }),
    clear: vi.fn(() => {
      store = {};
      return Promise.resolve();
    }),
    // For testing: allow access to internal store
    _getStore: () => store,
    _setStore: (newStore: Record<string, unknown>) => {
      store = newStore;
    },
  };
};

// Create storage mock
const localStorageArea = createStorageArea();
const syncStorageArea = createStorageArea();
const sessionStorageArea = createStorageArea();

export const chromeMock = {
  // chrome.tabs API
  tabs: {
    create: vi.fn((createProperties: chrome.tabs.CreateProperties) =>
      Promise.resolve({
        id: Math.floor(Math.random() * 10000),
        index: 0,
        pinned: false,
        highlighted: true,
        windowId: 1,
        active: true,
        incognito: false,
        selected: true,
        discarded: false,
        autoDiscardable: true,
        groupId: -1,
        url: createProperties.url || '',
        ...createProperties,
      })
    ),
    get: vi.fn((tabId: number) =>
      Promise.resolve({
        id: tabId,
        index: 0,
        pinned: false,
        highlighted: true,
        windowId: 1,
        active: true,
        incognito: false,
        selected: true,
        discarded: false,
        autoDiscardable: true,
        groupId: -1,
        status: 'complete',
        url: 'https://example.com',
      })
    ),
    query: vi.fn(() =>
      Promise.resolve([
        {
          id: 1,
          index: 0,
          pinned: false,
          highlighted: true,
          windowId: 1,
          active: true,
          incognito: false,
          selected: true,
          discarded: false,
          autoDiscardable: true,
          groupId: -1,
          url: 'https://example.com',
        },
      ])
    ),
    update: vi.fn((tabId: number, updateProperties: chrome.tabs.UpdateProperties) =>
      Promise.resolve({
        id: tabId,
        index: 0,
        pinned: false,
        highlighted: true,
        windowId: 1,
        active: true,
        incognito: false,
        selected: true,
        discarded: false,
        autoDiscardable: true,
        groupId: -1,
        ...updateProperties,
      })
    ),
    remove: vi.fn(() => Promise.resolve()),
    sendMessage: vi.fn(() => Promise.resolve()),
    onUpdated: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn(() => false),
    },
    onRemoved: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn(() => false),
    },
    onActivated: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn(() => false),
    },
  },

  // chrome.runtime API
  runtime: {
    id: 'mock-extension-id',
    sendMessage: vi.fn((message: unknown, callback?: (response: unknown) => void) => {
      // If a callback is provided, call it asynchronously with a mock tab ID
      if (callback) {
        setTimeout(() => callback(1), 0);
      }
      return Promise.resolve();
    }),
    onMessage: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn(() => false),
    },
    onConnect: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn(() => false),
    },
    onInstalled: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn(() => false),
    },
    getURL: vi.fn((path: string) => `chrome-extension://mock-extension-id/${path}`),
    getManifest: vi.fn(() => ({
      name: 'Mock Extension',
      version: '1.0.0',
      manifest_version: 3,
    })),
    connect: vi.fn(() => ({
      name: '',
      disconnect: vi.fn(),
      onDisconnect: {
        addListener: vi.fn(),
        removeListener: vi.fn(),
      },
      onMessage: {
        addListener: vi.fn(),
        removeListener: vi.fn(),
      },
      postMessage: vi.fn(),
    })),
    lastError: null as chrome.runtime.LastError | null,
  },

  // chrome.storage API
  storage: {
    local: localStorageArea,
    sync: syncStorageArea,
    session: sessionStorageArea,
    onChanged: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn(() => false),
    },
  },

  // chrome.cookies API
  cookies: {
    get: vi.fn((details: chrome.cookies.Details) =>
      Promise.resolve({
        name: details.name,
        value: 'mock-cookie-value',
        domain: new URL(details.url).hostname,
        hostOnly: true,
        path: '/',
        secure: true,
        httpOnly: false,
        sameSite: 'lax' as chrome.cookies.SameSiteStatus,
        session: false,
        storeId: '0',
      })
    ),
    getAll: vi.fn(() =>
      Promise.resolve([
        {
          name: 'mock-cookie',
          value: 'mock-value',
          domain: 'example.com',
          hostOnly: true,
          path: '/',
          secure: true,
          httpOnly: false,
          sameSite: 'lax' as chrome.cookies.SameSiteStatus,
          session: false,
          storeId: '0',
        },
      ])
    ),
    set: vi.fn((details: chrome.cookies.SetDetails) =>
      Promise.resolve({
        name: details.name || 'mock-cookie',
        value: details.value || 'mock-value',
        domain: details.domain || 'example.com',
        hostOnly: true,
        path: details.path || '/',
        secure: details.secure ?? true,
        httpOnly: details.httpOnly ?? false,
        sameSite: (details.sameSite || 'lax') as chrome.cookies.SameSiteStatus,
        session: false,
        storeId: '0',
      })
    ),
    remove: vi.fn(() => Promise.resolve({ url: '', name: '' })),
    onChanged: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
      hasListener: vi.fn(() => false),
    },
  },

  // chrome.windows API
  windows: {
    create: vi.fn(() =>
      Promise.resolve({
        id: 1,
        focused: true,
        top: 0,
        left: 0,
        width: 800,
        height: 600,
        incognito: false,
        type: 'normal',
        state: 'normal',
        alwaysOnTop: false,
      })
    ),
    get: vi.fn(() =>
      Promise.resolve({
        id: 1,
        focused: true,
        top: 0,
        left: 0,
        width: 800,
        height: 600,
        incognito: false,
        type: 'normal',
        state: 'normal',
        alwaysOnTop: false,
      })
    ),
    getCurrent: vi.fn(() =>
      Promise.resolve({
        id: 1,
        focused: true,
        top: 0,
        left: 0,
        width: 800,
        height: 600,
        incognito: false,
        type: 'normal',
        state: 'normal',
        alwaysOnTop: false,
      })
    ),
    update: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
  },

  // chrome.action API (Manifest V3)
  action: {
    setIcon: vi.fn(() => Promise.resolve()),
    setBadgeText: vi.fn(() => Promise.resolve()),
    setBadgeBackgroundColor: vi.fn(() => Promise.resolve()),
    setTitle: vi.fn(() => Promise.resolve()),
    setPopup: vi.fn(() => Promise.resolve()),
    openPopup: vi.fn(() => Promise.resolve()),
  },
};

// Export helper functions for test setup
export const resetChromeMocks = () => {
  // Reset all storage areas
  localStorageArea._setStore({});
  syncStorageArea._setStore({});
  sessionStorageArea._setStore({});

  // Clear all mock function calls
  Object.values(chromeMock.tabs).forEach((mock) => {
    if (typeof mock === 'function' && 'mockClear' in mock) {
      mock.mockClear();
    }
  });
  Object.values(chromeMock.runtime).forEach((mock) => {
    if (typeof mock === 'function' && 'mockClear' in mock) {
      mock.mockClear();
    }
  });
  Object.values(chromeMock.cookies).forEach((mock) => {
    if (typeof mock === 'function' && 'mockClear' in mock) {
      mock.mockClear();
    }
  });
};

// Type exports for use in tests
export type ChromeMock = typeof chromeMock;
