import { describe, it, expect, beforeEach, vi } from 'vitest';
import { chromeMock, resetChromeMocks } from '../../__mocks__/chrome';

// Mock the modules before importing
vi.mock('webextension-polyfill', () => ({
  default: chromeMock,
  storage: chromeMock.storage,
  tabs: chromeMock.tabs,
}));

// Mock all individual handlers
vi.mock('../../src/background/handlers/recording', () => ({
  handleRecordLogin: vi.fn().mockResolvedValue({ id: 1 }),
  handleLoginRecordingReady: vi.fn().mockResolvedValue(null),
  handleExternalRecordLogin: vi.fn().mockResolvedValue(null),
}));

vi.mock('../../src/background/handlers/playback', () => ({
  handlePlay: vi.fn().mockResolvedValue(null),
  handlePlaySuite: vi.fn().mockResolvedValue(null),
  handleStoppedPlaying: vi.fn().mockResolvedValue(null),
  handleTestRunStopped: vi.fn().mockResolvedValue(null),
  handleTestVariantRunStopped: vi.fn().mockResolvedValue(null),
  handleRedirectedToLogin: vi.fn().mockResolvedValue(null),
  handleLoginCompleted: vi.fn().mockResolvedValue(null),
  handleExternalRunTest: vi.fn().mockResolvedValue(null),
  handleExternalRunSuite: vi.fn().mockResolvedValue(null),
  handleExternalStopTest: vi.fn().mockResolvedValue(null),
  handleExternalTestLogin: vi.fn().mockResolvedValue(null),
}));

vi.mock('../../src/background/handlers/api', () => ({
  handleConsoleLog: vi.fn(),
  handleLoadTab: vi.fn().mockResolvedValue({ tab: { id: 1 } }),
  handleSendEvaluation: vi.fn().mockResolvedValue(null),
  handleFocusRefocusTab: vi.fn().mockResolvedValue(null),
  handleGetMyTabId: vi.fn().mockReturnValue(1),
  handleExternalCheckInstalled: vi.fn(),
  handleExternalSyncLocalStorage: vi.fn().mockResolvedValue(null),
  handleExternalGetRunningTestsCount: vi.fn().mockResolvedValue(null),
  handleExternalCreateTest: vi.fn().mockResolvedValue(null),
}));

import {
  handleStandardMessage,
  handleExternalMessage,
} from '../../src/background/handlers/index';
import {
  handleRecordLogin,
  handleLoginRecordingReady,
} from '../../src/background/handlers/recording';
import {
  handlePlay,
  handlePlaySuite,
  handleStoppedPlaying,
  handleTestRunStopped,
  handleTestVariantRunStopped,
  handleRedirectedToLogin,
  handleLoginCompleted,
  handleExternalRunTest,
  handleExternalRunSuite,
  handleExternalStopTest,
  handleExternalTestLogin,
} from '../../src/background/handlers/playback';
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

describe('Handlers Index', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChromeMocks();
  });

  describe('handleStandardMessage', () => {
    it('should assign uid to messages without one', async () => {
      const message = { type: 'consoleLog', data: 'test' } as RuntimeMessage;
      
      await handleStandardMessage(message);
      
      expect(message.uid).toBeDefined();
      expect(typeof message.uid).toBe('string');
    });

    it('should not reassign uid if already present', async () => {
      const message = { type: 'consoleLog', data: 'test', uid: 'existing-uid' } as RuntimeMessage;
      
      await handleStandardMessage(message);
      
      expect(message.uid).toBe('existing-uid');
    });

    it('should handle consoleLog message', async () => {
      const message = { type: 'consoleLog', data: 'test' } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handleConsoleLog).toHaveBeenCalledWith(message);
      expect(result).toBeNull();
    });

    it('should handle loadTab message', async () => {
      const message = { type: 'loadTab', initialURL: 'https://example.com' } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handleLoadTab).toHaveBeenCalledWith(message);
      expect(result).toEqual({ tab: { id: 1 } });
    });

    it('should handle recordLogin message', async () => {
      const message = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handleRecordLogin).toHaveBeenCalledWith(message);
      expect(result).toEqual({ id: 1 });
    });

    it('should handle loginRecordingReady message', async () => {
      const message = {
        type: 'loginRecordingReady',
        environmentId: 'env-123',
        recording: [],
      } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handleLoginRecordingReady).toHaveBeenCalledWith(message);
      expect(result).toBeNull();
    });

    it('should handle play message with variants', async () => {
      const message = {
        type: 'play',
        variants: [{ id: 'var1' }],
        test: { id: 'test1' },
      } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handlePlay).toHaveBeenCalledWith(message);
      expect(result).toBeNull();
    });

    it('should not handle play message without variants', async () => {
      const message = {
        type: 'play',
        events: [],
      } as RuntimeMessage;
      
      await handleStandardMessage(message);
      
      expect(handlePlay).not.toHaveBeenCalled();
    });

    it('should handle playSuite message', async () => {
      const message = {
        type: 'playSuite',
        items: [],
      } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handlePlaySuite).toHaveBeenCalledWith(message);
      expect(result).toBeNull();
    });

    it('should handle sendEvaluation message', async () => {
      const message = {
        type: 'sendEvaluation',
        token: 'token',
        variant_run_id: 'var-run-1',
        elapsedTime: [1000],
        html_blob: '<html></html>',
      } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handleSendEvaluation).toHaveBeenCalledWith(message);
      expect(result).toBeNull();
    });

    it('should handle stoppedPlaying message', async () => {
      const message = {
        type: 'stoppedPlaying',
        shouldRemoveAfter: true,
        variantTabId: 'var1-i1',
      } as RuntimeMessage;
      const sender = { tab: { id: 1 } } as chrome.runtime.MessageSender;
      
      const result = await handleStandardMessage(message, sender);
      
      expect(handleStoppedPlaying).toHaveBeenCalledWith(message, sender);
      expect(result).toBeNull();
    });

    it('should handle testRunStopped message', async () => {
      const message = {
        type: 'testRunStopped',
        test: { id: 'test1' },
      } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handleTestRunStopped).toHaveBeenCalledWith(message);
      expect(result).toBeNull();
    });

    it('should handle testVariantRunStopped message', async () => {
      const message = { type: 'testVariantRunStopped' } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(handleTestVariantRunStopped).toHaveBeenCalled();
      expect(result).toBeNull();
    });

    it('should handle focusRefocusTab message', async () => {
      const message = { type: 'focusRefocusTab' } as RuntimeMessage;
      const sender = { tab: { id: 1 } } as chrome.runtime.MessageSender;
      
      const result = await handleStandardMessage(message, sender);
      
      expect(handleFocusRefocusTab).toHaveBeenCalledWith(sender);
      expect(result).toBeNull();
    });

    it('should handle getMyTabId message', async () => {
      const message = { type: 'getMyTabId' } as RuntimeMessage;
      const sender = { tab: { id: 42 } } as chrome.runtime.MessageSender;
      const sendResponse = vi.fn();
      
      const result = await handleStandardMessage(message, sender, sendResponse);
      
      expect(handleGetMyTabId).toHaveBeenCalledWith(sender, sendResponse);
      expect(result).toBe(1);
    });

    it('should handle redirectedToLogin message', async () => {
      const message = { type: 'redirectedToLogin' } as RuntimeMessage;
      const sender = { tab: { id: 1 } } as chrome.runtime.MessageSender;
      
      const result = await handleStandardMessage(message, sender);
      
      expect(handleRedirectedToLogin).toHaveBeenCalledWith(
        sender,
        handleStandardMessage,
        handleExternalMessage
      );
      expect(result).toBeNull();
    });

    it('should handle loginCompleted message', async () => {
      const message = {
        type: 'loginCompleted',
        loginId: 'login1',
        successRate: 0.9,
      } as RuntimeMessage;
      const sender = { tab: { id: 1 } } as chrome.runtime.MessageSender;
      
      const result = await handleStandardMessage(message, sender);
      
      expect(handleLoginCompleted).toHaveBeenCalledWith(
        message,
        sender,
        handleStandardMessage,
        handleExternalMessage
      );
      expect(result).toBeNull();
    });

    it('should return null for unknown message types', async () => {
      const message = { type: 'unknown' } as RuntimeMessage;
      
      const result = await handleStandardMessage(message);
      
      expect(result).toBeNull();
    });
  });

  describe('handleExternalMessage', () => {
    it('should assign uid to messages without one', async () => {
      const message = { type: 'checkInstalled' } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      await handleExternalMessage(message, undefined, sendResponse);
      
      expect(message.uid).toBeDefined();
    });

    it('should not reassign uid if already present', async () => {
      const message = { type: 'checkInstalled', uid: 'existing-uid' } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      await handleExternalMessage(message, undefined, sendResponse);
      
      expect(message.uid).toBe('existing-uid');
    });

    it('should handle checkInstalled message', async () => {
      const message = { type: 'checkInstalled' } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(handleExternalCheckInstalled).toHaveBeenCalledWith(sendResponse);
      expect(result).toBeNull();
    });

    it('should handle syncLocalStorage message', async () => {
      const message = {
        type: 'syncLocalStorage',
        botId: 'bot-123',
        suiteId: 'suite-456',
        environmentId: 'env-789',
      } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(handleExternalSyncLocalStorage).toHaveBeenCalledWith(message, sendResponse);
      expect(result).toBeNull();
    });

    it('should handle getRunningTestsCount message', async () => {
      const message = { type: 'getRunningTestsCount' } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(handleExternalGetRunningTestsCount).toHaveBeenCalledWith(sendResponse);
      expect(result).toBeNull();
    });

    it('should handle createTest message', async () => {
      const message = {
        type: 'createTest',
        initialURL: 'https://example.com',
        suiteId: 'suite-123',
      } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(handleExternalCreateTest).toHaveBeenCalledWith(message, sendResponse);
      expect(result).toBeNull();
    });

    it('should handle runTest message', async () => {
      const message = {
        type: 'runTest',
        token: 'token',
        test: { id: 'test1' },
        environment: { id: 'env1' },
      } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(handleExternalRunTest).toHaveBeenCalledWith(message, sendResponse);
      expect(result).toBeNull();
    });

    it('should handle runSuite message', async () => {
      const message = {
        type: 'runSuite',
        token: 'token',
        tests: [],
        environment: { id: 'env1' },
      } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(handleExternalRunSuite).toHaveBeenCalledWith(message, sendResponse);
      expect(result).toBeNull();
    });

    it('should handle stopTest message', async () => {
      const message = {
        type: 'stopTest',
        token: 'token',
        test: { id: 'test1' },
      } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(handleExternalStopTest).toHaveBeenCalledWith(message, sendResponse);
      expect(result).toBeNull();
    });

    it('should handle external recordLogin message', async () => {
      const message = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      await handleExternalMessage(message, undefined, sendResponse);
      
      // External recordLogin is handled by handleExternalRecordLogin
    });

    it('should handle testLogin message', async () => {
      const message = {
        type: 'testLogin',
        token: 'token',
        environmentId: 'env-123',
        initialURL: 'https://example.com/login',
      } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(handleExternalTestLogin).toHaveBeenCalledWith(message, sendResponse);
      expect(result).toBeNull();
    });

    it('should return null for unknown message types', async () => {
      const message = { type: 'unknown' } as RuntimeMessage;
      const sendResponse = vi.fn();
      
      const result = await handleExternalMessage(message, undefined, sendResponse);
      
      expect(result).toBeNull();
    });
  });
});
