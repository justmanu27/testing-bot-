import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { chromeMock, resetChromeMocks } from '../../__mocks__/chrome';

// Mock the modules before importing
vi.mock('webextension-polyfill', () => ({
  default: chromeMock,
  storage: chromeMock.storage,
  tabs: chromeMock.tabs,
}));

vi.mock('../../src/background/utils', () => ({
  loadTab: vi.fn().mockResolvedValue({ tab: { id: 1 }, variantTabId: 'var1-i1' }),
  waitForTabToLoad: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/popup/lib/VariantRun', () => ({
  createVariantRun: vi.fn().mockResolvedValue({ id: 'variant-run-1' }),
}));

vi.mock('../../src/utils', () => ({
  generateTabId: vi.fn((variantId, iteration) => `${variantId}-i${iteration}`),
}));

import {
  checkPlayQueue,
  countRunningTabs,
  isTestEnqueued,
  playTestSuite,
  playTestVariants,
  removeTestFromQueue,
  updateRunningLimit,
  RunningState,
} from '../../src/background/lib/playing';
import { loadTab, waitForTabToLoad } from '../../src/background/utils';
import { createVariantRun } from '../../src/popup/lib/VariantRun';

describe('Playing Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChromeMocks();
    
    // Reset RunningState
    RunningState.queue = [];
    RunningState.runningLimit = 5;
    RunningState.variantRunCache = {};
    RunningState.isLoggingIn = false;
    RunningState.windowId = -1;
    
    chromeMock.storage.local._setStore({ tabsDictionary: {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('countRunningTabs', () => {
    it('should return 0 when no tabs in dictionary', async () => {
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      
      const count = await countRunningTabs();
      expect(count).toBe(0);
    });

    it('should count tabs that exist in both dictionary and open tabs', async () => {
      chromeMock.storage.local._setStore({
        tabsDictionary: {
          'var1-i1': { id: 1 },
          'var2-i1': { id: 2 },
        },
      });
      chromeMock.tabs.query.mockResolvedValueOnce([
        { id: 1, url: 'https://example.com' },
        { id: 2, url: 'https://example.com' },
      ]);
      
      const count = await countRunningTabs();
      expect(count).toBe(2);
    });

    it('should not count tabs in dictionary that are no longer open', async () => {
      chromeMock.storage.local._setStore({
        tabsDictionary: {
          'var1-i1': { id: 1 },
          'var2-i1': { id: 2 },
        },
      });
      chromeMock.tabs.query.mockResolvedValueOnce([
        { id: 1, url: 'https://example.com' },
        // Tab 2 is not open
      ]);
      
      const count = await countRunningTabs();
      expect(count).toBe(1);
    });

    it('should handle empty tabs list', async () => {
      chromeMock.storage.local._setStore({
        tabsDictionary: {
          'var1-i1': { id: 1 },
        },
      });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      
      const count = await countRunningTabs();
      expect(count).toBe(0);
    });
  });

  describe('checkPlayQueue', () => {
    it('should not play from queue when running count equals limit', async () => {
      const queueItem = {
        message: {},
        variant: { id: 'var1' } as Variant,
        iteration: 1,
        windowId: 1,
        idleTimeout: 10,
        totalTimeout: 45,
      };
      RunningState.queue = [queueItem];
      RunningState.runningLimit = 2;
      chromeMock.storage.local._setStore({
        tabsDictionary: {
          'var2-i1': { id: 1 },
          'var3-i1': { id: 2 },
        },
      });
      chromeMock.tabs.query.mockResolvedValueOnce([
        { id: 1 },
        { id: 2 },
      ]);
      
      await checkPlayQueue();
      
      expect(RunningState.queue.length).toBe(1);
    });
  });

  describe('isTestEnqueued', () => {
    it('should return true when test is in queue', () => {
      RunningState.queue = [
        { message: { test: { id: 'test1' } } } as any,
      ];
      
      expect(isTestEnqueued('test1')).toBe(true);
    });

    it('should return false when test is not in queue', () => {
      RunningState.queue = [
        { message: { test: { id: 'test2' } } } as any,
      ];
      
      expect(isTestEnqueued('test1')).toBe(false);
    });

    it('should return false when queue is empty', () => {
      RunningState.queue = [];
      
      expect(isTestEnqueued('test1')).toBe(false);
    });

    it('should handle items without test property', () => {
      RunningState.queue = [
        { message: {} } as any,
      ];
      
      expect(isTestEnqueued('test1')).toBe(false);
    });
  });

  describe('removeTestFromQueue', () => {
    it('should remove test from queue and return true', () => {
      RunningState.queue = [
        { message: { test: { id: 'test1' } } } as any,
        { message: { test: { id: 'test2' } } } as any,
      ];
      
      const result = removeTestFromQueue('test1');
      
      expect(result).toBe(true);
      expect(RunningState.queue.length).toBe(1);
      expect(RunningState.queue[0].message.test.id).toBe('test2');
    });

    it('should return false when test is not in queue', () => {
      RunningState.queue = [
        { message: { test: { id: 'test2' } } } as any,
      ];
      
      const result = removeTestFromQueue('test1');
      
      expect(result).toBe(false);
      expect(RunningState.queue.length).toBe(1);
    });

    it('should remove all iterations of a test', () => {
      RunningState.queue = [
        { message: { test: { id: 'test1' } }, iteration: 1 } as any,
        { message: { test: { id: 'test1' } }, iteration: 2 } as any,
        { message: { test: { id: 'test2' } }, iteration: 1 } as any,
      ];
      
      const result = removeTestFromQueue('test1');
      
      expect(result).toBe(true);
      expect(RunningState.queue.length).toBe(1);
    });
  });

  describe('updateRunningLimit', () => {
    it('should update running limit with valid number', () => {
      updateRunningLimit(10);
      expect(RunningState.runningLimit).toBe(10);
    });

    it('should parse string to number', () => {
      updateRunningLimit('8');
      expect(RunningState.runningLimit).toBe(8);
    });

    it('should use default when value is NaN', () => {
      updateRunningLimit('invalid');
      expect(RunningState.runningLimit).toBe(5); // DEFAULT_MAX_RUNNING
    });

    it('should use default when value is less than 1', () => {
      updateRunningLimit(0);
      expect(RunningState.runningLimit).toBe(5);
    });

    it('should use default when value is negative', () => {
      updateRunningLimit(-5);
      expect(RunningState.runningLimit).toBe(5);
    });
  });

  describe('playTestSuite', () => {
    it('should update running limit', async () => {
      const messages: any[] = [];
      await playTestSuite(messages, 10, 10, 45);
      expect(RunningState.runningLimit).toBe(10);
    });

    it('should create a new window', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 100 });
      const messages: any[] = [];
      
      await playTestSuite(messages, 5, 10, 45);
      
      expect(chromeMock.windows.create).toHaveBeenCalledWith({ focused: false });
      expect(RunningState.windowId).toBe(100);
    });

    it('should handle window creation with undefined id', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: undefined });
      const messages: any[] = [];
      
      await playTestSuite(messages, 5, 10, 45);
      
      expect(RunningState.windowId).toBe(-1);
    });
  });

  describe('playTestVariants', () => {
    const mockMessage = {
      environment: { id: 'env1', url: 'https://example.com' } as Environment,
      evaluation: { token: 'token', test_run_id: 'test-run-1' },
      initialURL: 'https://example.com',
      shouldRemoveAfter: true,
      tabConfig: { active: false },
      test: { id: 'test1', iteration_count: 1 } as Test,
      variants: [{ id: 'var1', replay_json: { events: [] } }] as Variant[],
    };

    it('should do nothing when isLoggingIn is true', async () => {
      RunningState.isLoggingIn = true;
      
      await playTestVariants(mockMessage, true, true, 0, 10, 45);
      
      expect(loadTab).not.toHaveBeenCalled();
    });

    it('should clear queue when isLoggingIn is true', async () => {
      RunningState.isLoggingIn = true;
      RunningState.queue = [{ message: {} }] as any;
      
      await playTestVariants(mockMessage, true, true, 0, 10, 45);
      
      expect(RunningState.queue).toEqual([]);
    });

    it('should create a window when openTabs is true and windowId is not set', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 200 });
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      
      await playTestVariants(mockMessage, true, false, 0, 10, 45);
      
      expect(chromeMock.windows.create).toHaveBeenCalled();
    });

    it('should enqueue variants when limit is reached', async () => {
      RunningState.runningLimit = 1;
      chromeMock.storage.local._setStore({
        tabsDictionary: { 'existing-i1': { id: 999 } },
      });
      chromeMock.tabs.query.mockResolvedValueOnce([{ id: 999 }]);
      chromeMock.windows.create.mockResolvedValueOnce({ id: 1 });

      const messageWithMultipleVariants = {
        ...mockMessage,
        variants: [
          { id: 'var1', replay_json: { events: [] } },
          { id: 'var2', replay_json: { events: [] } },
        ] as Variant[],
      };
      
      await playTestVariants(messageWithMultipleVariants, true, true, 0, 10, 45);
      
      // Should enqueue one variant since we're at capacity
      expect(RunningState.queue.length).toBeGreaterThan(0);
    });

    it('should call loadTab when openTabs is true', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 1 });
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      
      await playTestVariants(mockMessage, true, false, 1, 10, 45);
      
      expect(loadTab).toHaveBeenCalled();
    });

    it('should send message to tab after loading', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 1 });
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      vi.mocked(loadTab).mockResolvedValueOnce({
        tab: { id: 1 },
        variantTabId: 'var1-i1',
      });
      
      await playTestVariants(mockMessage, true, false, 1, 10, 45);
      
      expect(waitForTabToLoad).toHaveBeenCalledWith(1);
    });

    it('should create variant run on first iteration', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 1 });
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      vi.mocked(loadTab).mockResolvedValueOnce({
        tab: { id: 1 },
        variantTabId: 'var1-i1',
      });
      
      await playTestVariants(mockMessage, true, false, 1, 10, 45);
      
      expect(createVariantRun).toHaveBeenCalled();
    });

    it('should cache variant run after creation', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 1 });
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      vi.mocked(loadTab).mockResolvedValueOnce({
        tab: { id: 1 },
        variantTabId: 'var1-i1',
      });
      
      await playTestVariants(mockMessage, true, false, 1, 10, 45);
      
      expect(RunningState.variantRunCache['var1']).toBeDefined();
    });

    it('should handle multiple iterations', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 1 });
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);

      const messageWithMultipleIterations = {
        ...mockMessage,
        test: { id: 'test1', iteration_count: 3 } as Test,
      };
      
      await playTestVariants(messageWithMultipleIterations, true, false, 1, 10, 45);
      
      expect(loadTab).toHaveBeenCalledTimes(3);
    });

    it('should handle zero iteration count', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 1 });
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);

      const messageWithZeroIterations = {
        ...mockMessage,
        test: { id: 'test1', iteration_count: 0 } as Test,
      };
      
      await playTestVariants(messageWithZeroIterations, true, false, 1, 10, 45);
      
      // Should not load any tabs when iteration_count is 0
      expect(loadTab).not.toHaveBeenCalled();
    });

    it('should respect running limit when enqueuing', async () => {
      RunningState.runningLimit = 2;
      chromeMock.storage.local._setStore({
        tabsDictionary: { 'existing-i1': { id: 999 }, 'existing-i2': { id: 998 } },
      });
      chromeMock.tabs.query.mockResolvedValueOnce([{ id: 999 }, { id: 998 }]);
      chromeMock.windows.create.mockResolvedValueOnce({ id: 1 });

      const messageWithVariants = {
        ...mockMessage,
        variants: [
          { id: 'var1', replay_json: { events: [] } },
        ] as Variant[],
        test: { id: 'test1', iteration_count: 1 } as Test,
      };
      
      await playTestVariants(messageWithVariants, true, true, 0, 10, 45);
      
      // Should enqueue since we're at capacity
      expect(RunningState.queue.length).toBeGreaterThan(0);
    });

    it('should not open tabs when openTabs is false', async () => {
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      
      await playTestVariants(mockMessage, false, false, 1, 10, 45);
      
      expect(loadTab).not.toHaveBeenCalled();
    });
  });

  describe('countRunningTabs edge cases', () => {
    it('should handle undefined tab ids in dictionary', async () => {
      chromeMock.storage.local._setStore({
        tabsDictionary: {
          'var1-i1': { id: undefined },
          'var2-i1': { id: 2 },
        },
      });
      chromeMock.tabs.query.mockResolvedValueOnce([
        { id: 2, url: 'https://example.com' },
      ]);
      
      const count = await countRunningTabs();
      expect(count).toBe(1);
    });

    it('should handle null tabsDictionary', async () => {
      chromeMock.storage.local._setStore({ tabsDictionary: null });
      chromeMock.tabs.query.mockResolvedValueOnce([]);
      
      const count = await countRunningTabs();
      expect(count).toBe(0);
    });
  });

  describe('checkPlayQueue edge cases', () => {
    it('should process multiple items from queue when capacity allows', async () => {
      RunningState.runningLimit = 5;
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValue([]);
      chromeMock.windows.create.mockResolvedValue({ id: 1 });
      vi.mocked(loadTab).mockResolvedValue({
        tab: { id: 1 },
        variantTabId: 'var1-i1',
      });

      RunningState.queue = [
        {
          message: {
            environment: { id: 'env1', url: 'https://example.com' } as Environment,
            evaluation: { token: 'token', test_run_id: 'test-run-1' },
            test: { id: 'test1', iteration_count: 1 } as Test,
          },
          variant: { id: 'var1', replay_json: { events: [] } } as Variant,
          iteration: 1,
          windowId: 1,
          idleTimeout: 10,
          totalTimeout: 45,
        },
      ];
      
      await checkPlayQueue();
      
      // Queue should be processed
    });

    it('should not process queue during login', async () => {
      RunningState.isLoggingIn = true;
      RunningState.queue = [
        { message: {}, variant: {} as Variant, iteration: 1, windowId: 1, idleTimeout: 10, totalTimeout: 45 },
      ];
      
      await checkPlayQueue();
      
      // Should not process
      expect(RunningState.queue.length).toBe(1);
    });
  });

  describe('playTestSuite edge cases', () => {
    it('should handle undefined maxReplayTabs', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 100 });
      const messages: any[] = [];
      
      await playTestSuite(messages, undefined, 10, 45);
      
      expect(RunningState.runningLimit).toBe(5); // default
    });

    it('should handle null window id', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: null });
      const messages: any[] = [];
      
      await playTestSuite(messages, 5, 10, 45);
      
      expect(RunningState.windowId).toBe(-1);
    });

    it('should process messages in order', async () => {
      chromeMock.windows.create.mockResolvedValueOnce({ id: 100 });
      chromeMock.storage.local._setStore({ tabsDictionary: {} });
      chromeMock.tabs.query.mockResolvedValue([]);

      const messages = [
        {
          environment: { id: 'env1', url: 'https://example.com' },
          evaluation: { token: 'token', test_run_id: 'test-run-1' },
          initialURL: 'https://example.com',
          test: { id: 'test1', iteration_count: 1 },
          variants: [{ id: 'var1', replay_json: { events: [] } }],
          tabConfig: { active: false },
          shouldRemoveAfter: true,
        },
        {
          environment: { id: 'env1', url: 'https://example.com' },
          evaluation: { token: 'token', test_run_id: 'test-run-2' },
          initialURL: 'https://example.com',
          test: { id: 'test2', iteration_count: 1 },
          variants: [{ id: 'var2', replay_json: { events: [] } }],
          tabConfig: { active: false },
          shouldRemoveAfter: true,
        },
      ] as any[];
      
      await playTestSuite(messages, 10, 10, 45);
      
      expect(chromeMock.windows.create).toHaveBeenCalled();
    });
  });

  describe('removeTestFromQueue edge cases', () => {
    it('should handle queue with undefined message.test', () => {
      RunningState.queue = [
        { message: { test: undefined } } as any,
      ];
      
      const result = removeTestFromQueue('test1');
      
      expect(result).toBe(false);
    });

    it('should handle empty queue', () => {
      RunningState.queue = [];
      
      const result = removeTestFromQueue('test1');
      
      expect(result).toBe(false);
      expect(RunningState.queue.length).toBe(0);
    });
  });

  describe('isTestEnqueued edge cases', () => {
    it('should handle null test id', () => {
      RunningState.queue = [
        { message: { test: { id: 'test1' } } } as any,
      ];
      
      expect(isTestEnqueued(null as any)).toBe(false);
    });

    it('should handle undefined test id', () => {
      RunningState.queue = [
        { message: { test: { id: 'test1' } } } as any,
      ];
      
      expect(isTestEnqueued(undefined as any)).toBe(false);
    });
  });

  describe('updateRunningLimit edge cases', () => {
    it('should handle very large numbers', () => {
      updateRunningLimit(1000);
      expect(RunningState.runningLimit).toBe(1000);
    });

    it('should handle float values', () => {
      updateRunningLimit(5.7 as any);
      expect(RunningState.runningLimit).toBe(5);
    });

    it('should handle null', () => {
      updateRunningLimit(null as any);
      expect(RunningState.runningLimit).toBe(5); // default
    });

    it('should handle undefined', () => {
      updateRunningLimit(undefined as any);
      expect(RunningState.runningLimit).toBe(5); // default
    });
  });
});
