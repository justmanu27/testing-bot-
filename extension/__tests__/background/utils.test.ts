import { describe, it, expect, beforeEach, vi } from 'vitest';
import { chromeMock, resetChromeMocks } from '../../__mocks__/chrome';

// Import the utilities we're testing
import { createNewTab, loadTab, waitForTabToLoad, PlayHistory } from '../../src/background/utils';

describe('Background Utils', () => {
  beforeEach(() => {
    resetChromeMocks();
    vi.clearAllMocks();
  });

  describe('createNewTab', () => {
    it('should create a new tab with the given URL', async () => {
      const url = 'https://example.com';
      const tab = await createNewTab(url);

      expect(chromeMock.tabs.create).toHaveBeenCalledWith({ url });
      expect(tab).toHaveProperty('id');
      expect(tab).toHaveProperty('url', url);
    });

    it('should merge additional config options', async () => {
      const url = 'https://example.com';
      const config = { active: false, pinned: true };
      
      await createNewTab(url, config);

      expect(chromeMock.tabs.create).toHaveBeenCalledWith({
        url,
        active: false,
        pinned: true,
      });
    });
  });

  describe('loadTab', () => {
    beforeEach(() => {
      // Set up initial storage state
      chromeMock.storage.local._setStore({
        tabsDictionary: {},
      });
    });

    it('should create a new tab with correct URL', async () => {
      const result = await loadTab({
        initialURL: 'https://example.com',
        tabConfig: {},
      });

      expect(result.tab).toBeDefined();
      expect(chromeMock.tabs.create).toHaveBeenCalled();
    });

    it('should prepend http:// if URL does not start with http', async () => {
      await loadTab({
        initialURL: 'example.com',
        tabConfig: {},
      });

      expect(chromeMock.tabs.create).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'http://example.com',
        })
      );
    });

    it('should not modify URL that starts with http', async () => {
      await loadTab({
        initialURL: 'https://example.com',
        tabConfig: {},
      });

      expect(chromeMock.tabs.create).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://example.com',
        })
      );
    });

    it('should store tab in dictionary when variantId is provided', async () => {
      const result = await loadTab({
        initialURL: 'https://example.com',
        tabConfig: {},
        variantId: 'variant-123',
        iteration: 1,
      });

      expect(result.variantTabId).toBe('variant-123-i1');
      expect(chromeMock.storage.local.set).toHaveBeenCalled();
    });

    it('should use provided windowId in tab config', async () => {
      await loadTab({
        initialURL: 'https://example.com',
        tabConfig: {},
        windowId: 42,
      });

      expect(chromeMock.tabs.create).toHaveBeenCalledWith(
        expect.objectContaining({
          windowId: 42,
        })
      );
    });

    it('should query and update existing tab in window', async () => {
      // Mock tabs.query to return a tab with empty URL
      chromeMock.tabs.query.mockResolvedValueOnce([
        {
          id: 1,
          url: 'chrome://newtab/',
          windowId: 42,
        },
      ] as any);

      await loadTab({
        initialURL: 'https://example.com',
        tabConfig: {},
        windowId: 42,
      });

      expect(chromeMock.tabs.query).toHaveBeenCalledWith({ windowId: 42 });
      expect(chromeMock.tabs.update).toHaveBeenCalled();
    });
  });

  describe('waitForTabToLoad', () => {
    it('should resolve immediately if tab is already complete', async () => {
      chromeMock.tabs.get.mockImplementation((tabId: number, callback: (tab: chrome.tabs.Tab) => void) => {
        callback({
          id: tabId,
          status: 'complete',
        } as chrome.tabs.Tab);
      });

      const result = await waitForTabToLoad(1);
      expect(result).toBe(true);
    });

    it('should reject if tab is not found', async () => {
      chromeMock.tabs.get.mockImplementation((tabId: number, callback: (tab: chrome.tabs.Tab | undefined) => void) => {
        callback(undefined);
      });

      await expect(waitForTabToLoad(999)).rejects.toThrow('Tab 999 not found');
    });

    it('should wait for tab to complete loading', async () => {
      let updateListener: ((tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => void) | null = null;

      chromeMock.tabs.get.mockImplementation((tabId: number, callback: (tab: chrome.tabs.Tab) => void) => {
        callback({
          id: tabId,
          status: 'loading',
        } as chrome.tabs.Tab);
      });

      chromeMock.tabs.onUpdated.addListener.mockImplementation((listener: any) => {
        updateListener = listener;
      });

      const promise = waitForTabToLoad(1);

      // Simulate tab completing load
      setTimeout(() => {
        if (updateListener) {
          updateListener(1, { status: 'complete' });
        }
      }, 10);

      const result = await promise;
      expect(result).toBe(true);
    });
  });

  describe('PlayHistory', () => {
    beforeEach(() => {
      PlayHistory.messages = [];
      chromeMock.storage.local._setStore({
        tabsDictionary: {},
      });
    });

    describe('push', () => {
      it('should add message to history', () => {
        const message = { type: 'play', id: '1' };
        PlayHistory.push(message);

        expect(PlayHistory.messages).toHaveLength(1);
        expect(PlayHistory.messages[0]).toEqual(message);
      });

      it('should limit history to MAX_HISTORY_LENGTH', () => {
        // Push 20 messages (more than MAX_HISTORY_LENGTH of 15)
        for (let i = 0; i < 20; i++) {
          PlayHistory.push({ type: 'play', id: String(i) });
        }

        expect(PlayHistory.messages.length).toBeLessThanOrEqual(15);
      });
    });

    describe('getVariantTabIds', () => {
      it('should return empty array for unknown message type', () => {
        const result = PlayHistory.getVariantTabIds({ type: 'unknown' });
        expect(result).toEqual([]);
      });

      it('should return variant tab ids for play message', () => {
        const message = {
          type: 'play',
          variants: [{ id: 'v1' }, { id: 'v2' }],
          test: { iteration_count: 2 },
        };

        const result = PlayHistory.getVariantTabIds(message);

        expect(result).toContain('v1-i1');
        expect(result).toContain('v1-i2');
        expect(result).toContain('v2-i1');
        expect(result).toContain('v2-i2');
      });

      it('should return variant tab ids for runTest message', () => {
        const message = {
          type: 'runTest',
          test: {
            variants: [{ id: 'v1' }],
            iteration_count: 1,
          },
        };

        const result = PlayHistory.getVariantTabIds(message);

        expect(result).toEqual(['v1-i1']);
      });

      it('should return variant tab ids for playSuite message', () => {
        const message = {
          type: 'playSuite',
          items: [
            {
              variants: [{ id: 'v1' }],
              test: { iteration_count: 1 },
            },
            {
              variants: [{ id: 'v2' }],
              test: { iteration_count: 1 },
            },
          ],
        };

        const result = PlayHistory.getVariantTabIds(message);

        expect(result).toContain('v1-i1');
        expect(result).toContain('v2-i1');
      });

      it('should return variant tab ids for runSuite message', () => {
        const message = {
          type: 'runSuite',
          tests: [
            {
              variants: [{ id: 'v1' }],
              iteration_count: 1,
            },
          ],
        };

        const result = PlayHistory.getVariantTabIds(message);

        expect(result).toEqual(['v1-i1']);
      });
    });

    describe('getTabs', () => {
      it('should return tabs from dictionary matching variant tab ids', async () => {
        chromeMock.storage.local._setStore({
          tabsDictionary: {
            'v1-i1': { id: 1 },
            'v2-i1': { id: 2 },
          },
        });

        const message = {
          type: 'play',
          variants: [{ id: 'v1' }, { id: 'v2' }],
          test: { iteration_count: 1 },
        };

        const tabs = await PlayHistory.getTabs(message);

        expect(tabs).toHaveLength(2);
      });

      it('should return empty array when no matching tabs', async () => {
        chromeMock.storage.local._setStore({
          tabsDictionary: {},
        });

        const message = {
          type: 'play',
          variants: [{ id: 'v1' }],
          test: { iteration_count: 1 },
        };

        const tabs = await PlayHistory.getTabs(message);

        expect(tabs).toEqual([]);
      });
    });

    describe('getMessage', () => {
      it('should return the message that opened a specific tab', async () => {
        chromeMock.storage.local._setStore({
          tabsDictionary: {
            'v1-i1': { id: 42 },
          },
        });

        const message = {
          type: 'play',
          variants: [{ id: 'v1' }],
          test: { iteration_count: 1 },
        };

        PlayHistory.push(message);

        const result = await PlayHistory.getMessage(42);

        expect(result).toEqual(message);
      });

      it('should return undefined when no message found for tab', async () => {
        chromeMock.storage.local._setStore({
          tabsDictionary: {},
        });

        const result = await PlayHistory.getMessage(999);

        expect(result).toBeUndefined();
      });

      it('should return most recent matching message', async () => {
        chromeMock.storage.local._setStore({
          tabsDictionary: {
            'v1-i1': { id: 42 },
          },
        });

        const oldMessage = {
          type: 'play',
          variants: [{ id: 'v1' }],
          test: { iteration_count: 1 },
          timestamp: 1,
        };

        const newMessage = {
          type: 'play',
          variants: [{ id: 'v1' }],
          test: { iteration_count: 1 },
          timestamp: 2,
        };

        PlayHistory.push(oldMessage);
        PlayHistory.push(newMessage);

        const result = await PlayHistory.getMessage(42);

        expect(result).toEqual(newMessage);
      });
    });
  });
});
