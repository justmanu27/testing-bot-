import { describe, it, expect, beforeEach, vi } from 'vitest';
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

vi.mock('../../src/background/lib/evaluation', () => ({
  createEvaluation: vi.fn().mockResolvedValue({ id: 'eval-1' }),
}));

vi.mock('../../src/background/lib/playing', () => ({
  countRunningTabs: vi.fn().mockResolvedValue(3),
}));

import {
  handleConsoleLog,
  handleLoadTab,
  handleSendEvaluation,
  handleFocusRefocusTab,
  handleGetMyTabId,
  handleExternalCheckInstalled,
  handleExternalSyncLocalStorage,
  handleExternalGetRunningTestsCount,
  handleExternalCreateTest,
} from '../../src/background/handlers/api';
import { loadTab, waitForTabToLoad } from '../../src/background/utils';
import { createEvaluation } from '../../src/background/lib/evaluation';
import { countRunningTabs } from '../../src/background/lib/playing';

describe('API Handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChromeMocks();
    chromeMock.storage.local._setStore({});
  });

  describe('handleConsoleLog', () => {
    it('should log message data to console', () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const message: ConsoleLogMessage = {
        type: 'consoleLog',
        data: 'Test log message',
      };
      
      handleConsoleLog(message);
      
      expect(consoleSpy).toHaveBeenCalledWith('[bottest-ai]', 'Test log message');
      consoleSpy.mockRestore();
    });

    it('should handle object data', () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const message: ConsoleLogMessage = {
        type: 'consoleLog',
        data: { key: 'value', nested: { prop: 123 } },
      };
      
      handleConsoleLog(message);
      
      expect(consoleSpy).toHaveBeenCalledWith('[bottest-ai]', { key: 'value', nested: { prop: 123 } });
      consoleSpy.mockRestore();
    });

    it('should handle null data', () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const message: ConsoleLogMessage = {
        type: 'consoleLog',
        data: null,
      };
      
      handleConsoleLog(message);
      
      expect(consoleSpy).toHaveBeenCalledWith('[bottest-ai]', null);
      consoleSpy.mockRestore();
    });
  });

  describe('handleLoadTab', () => {
    it('should call loadTab with message parameters', async () => {
      const message: LoadTabMessage = {
        type: 'loadTab',
        initialURL: 'https://example.com',
        tabConfig: { active: true },
      };
      
      await handleLoadTab(message);
      
      expect(loadTab).toHaveBeenCalledWith(message);
    });

    it('should return tab data', async () => {
      const message: LoadTabMessage = {
        type: 'loadTab',
        initialURL: 'https://example.com',
      };
      
      const result = await handleLoadTab(message);
      
      expect(result).toEqual({ tab: { id: 1 }, variantTabId: 'var1-i1' });
    });
  });

  describe('handleSendEvaluation', () => {
    it('should call createEvaluation with correct parameters', async () => {
      const message: SendEvaluationMessage = {
        type: 'sendEvaluation',
        token: 'test-token',
        variant_run_id: 'var-run-1',
        elapsedTime: [1000, 2000, 3000],
        html_blob: '<html>test</html>',
      };
      
      await handleSendEvaluation(message);
      
      expect(createEvaluation).toHaveBeenCalledWith('test-token', {
        variant_run_id: 'var-run-1',
        replayed_elapsed_seconds: 6, // (1000 + 2000 + 3000) / 1000
        replayed_elapsed_seconds_separated: [1, 2, 3], // Each divided by 1000
        html_blob: '<html>test</html>',
      });
    });

    it('should handle empty elapsed time array', async () => {
      const message: SendEvaluationMessage = {
        type: 'sendEvaluation',
        token: 'test-token',
        variant_run_id: 'var-run-1',
        elapsedTime: [],
        html_blob: '<html>test</html>',
      };
      
      await handleSendEvaluation(message);
      
      expect(createEvaluation).toHaveBeenCalledWith('test-token', {
        variant_run_id: 'var-run-1',
        replayed_elapsed_seconds: 0,
        replayed_elapsed_seconds_separated: [],
        html_blob: '<html>test</html>',
      });
    });

    it('should log the variant run id', async () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const message: SendEvaluationMessage = {
        type: 'sendEvaluation',
        token: 'test-token',
        variant_run_id: 'var-run-1',
        elapsedTime: [1000],
        html_blob: '<html>test</html>',
      };
      
      await handleSendEvaluation(message);
      
      expect(consoleSpy).toHaveBeenCalledWith('Sent evaluation for:', 'var-run-1');
      consoleSpy.mockRestore();
    });
  });

  describe('handleFocusRefocusTab', () => {
    it('should focus the sender tab', async () => {
      const sender = { tab: { id: 5 } } as chrome.runtime.MessageSender;
      
      await handleFocusRefocusTab(sender);
      
      expect(chromeMock.tabs.update).toHaveBeenCalledWith(5, { active: true });
    });

    it('should not throw when sender has no tab', async () => {
      const sender = {} as chrome.runtime.MessageSender;
      
      await expect(handleFocusRefocusTab(sender)).resolves.not.toThrow();
    });

    it('should not throw when sender is undefined', async () => {
      await expect(handleFocusRefocusTab(undefined)).resolves.not.toThrow();
    });

    it('should handle sender with tab but no id', async () => {
      const sender = { tab: {} } as chrome.runtime.MessageSender;
      
      await expect(handleFocusRefocusTab(sender)).resolves.not.toThrow();
    });
  });

  describe('handleGetMyTabId', () => {
    it('should return tab id via sendResponse', () => {
      const sender = { tab: { id: 42 } } as chrome.runtime.MessageSender;
      const sendResponse = vi.fn();
      
      handleGetMyTabId(sender, sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ tabId: 42 });
    });

    it('should return the tab id', () => {
      const sender = { tab: { id: 42 } } as chrome.runtime.MessageSender;
      
      const result = handleGetMyTabId(sender);
      
      expect(result).toBe(42);
    });

    it('should handle undefined sender', () => {
      const sendResponse = vi.fn();
      
      const result = handleGetMyTabId(undefined, sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ tabId: undefined });
      expect(result).toBeUndefined();
    });

    it('should handle sender without tab', () => {
      const sender = {} as chrome.runtime.MessageSender;
      const sendResponse = vi.fn();
      
      const result = handleGetMyTabId(sender, sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ tabId: undefined });
      expect(result).toBeUndefined();
    });
  });

  describe('handleExternalCheckInstalled', () => {
    it('should respond with installed: true', () => {
      const sendResponse = vi.fn();
      
      handleExternalCheckInstalled(sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ installed: true });
    });

    it('should not throw when sendResponse is undefined', () => {
      expect(() => handleExternalCheckInstalled(undefined)).not.toThrow();
    });
  });

  describe('handleExternalSyncLocalStorage', () => {
    it('should update local storage with provided ids', async () => {
      const message: SyncLocalStorageMessage = {
        type: 'syncLocalStorage',
        botId: 'bot-123',
        suiteId: 'suite-456',
        environmentId: 'env-789',
      };
      const sendResponse = vi.fn();
      
      await handleExternalSyncLocalStorage(message, sendResponse);
      
      expect(chromeMock.storage.local.set).toHaveBeenCalledWith({
        selectedBotId: 'bot-123',
        selectedSuiteId: 'suite-456',
        selectedEnvironmentId: 'env-789',
      });
    });

    it('should respond with success: true', async () => {
      const message: SyncLocalStorageMessage = {
        type: 'syncLocalStorage',
        botId: 'bot-123',
        suiteId: 'suite-456',
        environmentId: 'env-789',
      };
      const sendResponse = vi.fn();
      
      await handleExternalSyncLocalStorage(message, sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ success: true });
    });

    it('should handle null values', async () => {
      const message: SyncLocalStorageMessage = {
        type: 'syncLocalStorage',
        botId: null as any,
        suiteId: null as any,
        environmentId: null as any,
      };
      const sendResponse = vi.fn();
      
      await handleExternalSyncLocalStorage(message, sendResponse);
      
      expect(chromeMock.storage.local.set).toHaveBeenCalledWith({
        selectedBotId: null,
        selectedSuiteId: null,
        selectedEnvironmentId: null,
      });
    });
  });

  describe('handleExternalGetRunningTestsCount', () => {
    it('should return running tests count', async () => {
      const sendResponse = vi.fn();
      
      await handleExternalGetRunningTestsCount(sendResponse);
      
      expect(countRunningTabs).toHaveBeenCalled();
      expect(sendResponse).toHaveBeenCalledWith({ runningTestsCount: 3 });
    });

    it('should not throw when sendResponse is undefined', async () => {
      await expect(handleExternalGetRunningTestsCount(undefined)).resolves.not.toThrow();
    });
  });

  describe('handleExternalCreateTest', () => {
    it('should load tab with active: true', async () => {
      const message: CreateTestMessage = {
        type: 'createTest',
        initialURL: 'https://example.com',
        suiteId: 'suite-123',
      };
      
      await handleExternalCreateTest(message);
      
      expect(loadTab).toHaveBeenCalledWith({
        ...message,
        tabConfig: { active: true },
      });
    });

    it('should wait for tab to load', async () => {
      const message: CreateTestMessage = {
        type: 'createTest',
        initialURL: 'https://example.com',
        suiteId: 'suite-123',
      };
      
      await handleExternalCreateTest(message);
      
      expect(waitForTabToLoad).toHaveBeenCalledWith(1);
    });

    it('should send record message to tab', async () => {
      const message: CreateTestMessage = {
        type: 'createTest',
        initialURL: 'https://example.com',
        suiteId: 'suite-123',
      };
      
      await handleExternalCreateTest(message);
      
      expect(chromeMock.tabs.sendMessage).toHaveBeenCalledWith(1, {
        type: 'record',
        suiteId: 'suite-123',
      });
    });

    it('should respond with success: true when tab is created', async () => {
      const message: CreateTestMessage = {
        type: 'createTest',
        initialURL: 'https://example.com',
        suiteId: 'suite-123',
      };
      const sendResponse = vi.fn();
      
      await handleExternalCreateTest(message, sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ success: true });
    });

    it('should respond with success: false when tab creation fails', async () => {
      vi.mocked(loadTab).mockResolvedValueOnce({ tab: { id: undefined }, variantTabId: null });
      
      const message: CreateTestMessage = {
        type: 'createTest',
        initialURL: 'https://example.com',
        suiteId: 'suite-123',
      };
      const sendResponse = vi.fn();
      
      await handleExternalCreateTest(message, sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ success: false });
    });
  });
});
