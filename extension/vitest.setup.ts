import '@testing-library/jest-dom';
import React from 'react';
import { vi } from 'vitest';
import { chromeMock } from './__mocks__/chrome';

// Make React available globally for JSX
globalThis.React = React;

// Set up Chrome API mocks globally
Object.defineProperty(globalThis, 'chrome', {
  value: chromeMock,
  writable: true,
});

// Mock webextension-polyfill
vi.mock('webextension-polyfill', () => ({
  default: chromeMock,
  storage: chromeMock.storage,
  tabs: chromeMock.tabs,
  runtime: chromeMock.runtime,
  cookies: chromeMock.cookies,
}));

// Mock fetch for API calls
const mockFetch = vi.fn(() =>
  Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve({}),
    text: () => Promise.resolve(''),
    headers: new Headers(),
  })
) as unknown as typeof fetch;

globalThis.fetch = mockFetch;

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
    get length() {
      return Object.keys(store).length;
    },
    key: vi.fn((index: number) => Object.keys(store)[index] ?? null),
  };
})();

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
});

// Mock MutationObserver
class MockMutationObserver {
  callback: MutationCallback;
  
  constructor(callback: MutationCallback) {
    this.callback = callback;
  }
  
  observe() {
    // No-op in tests
  }
  
  disconnect() {
    // No-op in tests
  }
  
  takeRecords(): MutationRecord[] {
    return [];
  }
}

globalThis.MutationObserver = MockMutationObserver as unknown as typeof MutationObserver;

// Reset all mocks between tests
beforeEach(() => {
  vi.clearAllMocks();
  localStorageMock.clear();
});
