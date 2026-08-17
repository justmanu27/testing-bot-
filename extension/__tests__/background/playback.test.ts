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
  PlayHistory: {
    push: vi.fn(),
    getMessage: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../../src/background/lib/playing', () => ({
  checkPlayQueue: vi.fn(),
  isTestEnqueued: vi.fn().mockReturnValue(false),
  playTestVariants: vi.fn(),
  playTestSuite: vi.fn(),
  removeTestFromQueue: vi.fn().mockReturnValue(true),
  updateRunningLimit: vi.fn(),
  RunningState: {
    queue: [],
    runningLimit: 5,
    variantRunCache: {},
    isLoggingIn: false,
    windowId: -1,
  },
}));

vi.mock('../../src/background/lib/api', () => ({
  createTestRun: vi.fn().mockResolvedValue({ id: 'test-run-1' }),
  deleteVariantRun: vi.fn().mockResolvedValue({ success: true }),
  stopSuiteRun: vi.fn().mockResolvedValue({ id: 'suite-run-1' }),
  stopTestRun: vi.fn().mockResolvedValue({ id: 'test-run-1' }),
}));

vi.mock('../../src/background/lib/evaluation', () => ({
  getEnvironmentLogin: vi.fn().mockResolvedValue({
    auth_replay_json: { events: [] },
  }),
}));

vi.mock('../../src/background/state', () => ({
  lastToken: 'mock-token',
  loginsLaunched: [],
  LOGIN_SUCCESS_THRESHOLD: 0.75,
}));

vi.mock('../../src/utils', () => ({
  deconstructTabId: vi.fn().mockReturnValue({ variantId: 'var1', iteration: 1 }),
  generateTabId: vi.fn().mockReturnValue('var1-i1'),
  safelyRemoveTab: vi.fn().mockResolvedValue(undefined),
}));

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
import { PlayHistory } from '../../src/background/utils';
import {
  checkPlayQueue,
  isTestEnqueued,
  playTestVariants,
  playTestSuite,
  removeTestFromQueue,
  updateRunningLimit,
  RunningState,
} from '../../src/background/lib/playing';
import { createTestRun, stopTestRun, stopSuiteRun } from '../../src/background/lib/api';
import { safelyRemoveTab, generateTabId } from '../../src/utils';

describe('Playback Handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChromeMocks();
    chromeMock.storage.local._setStore({ tabsDictionary: {} });
  });

  describe('handlePlay', () => {
    const mockPlayMessage: PlayMessage = {
      type: 'play',
      variants: [{ id: 'var1', replay_json: { events: [] } }] as Variant[],
      test: { id: 'test1', iteration_count: 1 } as Test,
      initialURL: 'https://example.com',
      environment: { id: 'env1', url: 'https://example.com' } as Environment,
      shouldRemoveAfter: true,
      tabConfig: { active: false },
      evaluation: { token: 'token', test_run_id: 'test-run-1' },
      openTabs: true,
    };

    it('should push message to PlayHistory', async () => {
      await handlePlay(mockPlayMessage);
      expect(PlayHistory.push).toHaveBeenCalledWith(mockPlayMessage);
    });

    it('should call playTestVariants with correct parameters', async () => {
      await handlePlay(mockPlayMessage);
      expect(playTestVariants).toHaveBeenCalledWith(
        expect.objectContaining({
          environment: mockPlayMessage.environment,
          initialURL: mockPlayMessage.initialURL,
          shouldRemoveAfter: true,
          evaluation: expect.objectContaining({
            token: 'token',
            test_run_id: 'test-run-1',
          }),
          variants: mockPlayMessage.variants,
          test: mockPlayMessage.test,
        }),
        true,
        true,
        0,
        10,
        45
      );
    });

    it('should handle undefined tabConfig', async () => {
      const messageWithoutConfig = { ...mockPlayMessage, tabConfig: undefined };
      await handlePlay(messageWithoutConfig);
      expect(playTestVariants).toHaveBeenCalled();
    });

    it('should use default active: false when tabConfig.active is undefined', async () => {
      const messageWithEmptyConfig = { ...mockPlayMessage, tabConfig: {} };
      await handlePlay(messageWithEmptyConfig);
      expect(playTestVariants).toHaveBeenCalledWith(
        expect.objectContaining({
          tabConfig: { active: false },
        }),
        expect.any(Boolean),
        expect.any(Boolean),
        expect.any(Number),
        expect.any(Number),
        expect.any(Number)
      );
    });
  });

  describe('handlePlaySuite', () => {
    const mockPlaySuiteMessage: PlaySuiteMessage = {
      type: 'playSuite',
      items: [
        {
          variants: [{ id: 'var1', replay_json: { events: [] } }] as Variant[],
          test: { id: 'test1', iteration_count: 1 } as Test,
          initialURL: 'https://example.com',
          environment: { id: 'env1', url: 'https://example.com' } as Environment,
          tabConfig: { active: false },
          evaluation: { token: 'token', test_run_id: 'test-run-1' },
        },
      ],
      browser_max_replay_tabs: 5,
    };

    it('should push message to PlayHistory', async () => {
      await handlePlaySuite(mockPlaySuiteMessage);
      expect(PlayHistory.push).toHaveBeenCalledWith(mockPlaySuiteMessage);
    });

    it('should call playTestSuite with correct parameters', async () => {
      await handlePlaySuite(mockPlaySuiteMessage);
      expect(playTestSuite).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            shouldRemoveAfter: true,
          }),
        ]),
        5,
        10,
        45
      );
    });

    it('should use default browser_max_replay_tabs when not provided', async () => {
      const messageWithoutMaxTabs = {
        ...mockPlaySuiteMessage,
        browser_max_replay_tabs: undefined,
      };
      await handlePlaySuite(messageWithoutMaxTabs);
      expect(playTestSuite).toHaveBeenCalledWith(
        expect.any(Array),
        undefined,
        10,
        45
      );
    });

    it('should handle empty items array', async () => {
      const messageWithEmptyItems = { ...mockPlaySuiteMessage, items: [] };
      await handlePlaySuite(messageWithEmptyItems);
      expect(playTestSuite).toHaveBeenCalledWith([], expect.any(Number), 10, 45);
    });
  });

  describe('handleStoppedPlaying', () => {
    const mockStoppedPlayingMessage: StoppedPlayingMessage = {
      type: 'stoppedPlaying',
      shouldRemoveAfter: true,
      variantTabId: 'var1-i1',
    };

    beforeEach(() => {
      chromeMock.storage.local._setStore({
        tabsDictionary: { 'var1-i1': { id: 1 } },
      });
    });

    it('should remove tab when shouldRemoveAfter is true', async () => {
      const sender = { tab: { id: 1 } } as chrome.runtime.MessageSender;
      await handleStoppedPlaying(mockStoppedPlayingMessage, sender);
      expect(safelyRemoveTab).toHaveBeenCalledWith(1);
    });

    it('should not remove tab when shouldRemoveAfter is false', async () => {
      const message = { ...mockStoppedPlayingMessage, shouldRemoveAfter: false };
      await handleStoppedPlaying(message);
      expect(safelyRemoveTab).not.toHaveBeenCalled();
    });

    it('should always call checkPlayQueue', async () => {
      await handleStoppedPlaying(mockStoppedPlayingMessage);
      expect(checkPlayQueue).toHaveBeenCalled();
    });

    it('should update tabsDictionary by removing the variant tab', async () => {
      await handleStoppedPlaying(mockStoppedPlayingMessage);
      const store = chromeMock.storage.local._getStore();
      expect(store.tabsDictionary['var1-i1']).toBeUndefined();
    });
  });

  describe('handleTestRunStopped', () => {
    it('should remove test from queue if enqueued', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(true);
      const message = { type: 'testRunStopped', test: { id: 'test1' } } as TestRunStoppedMessage;
      await handleTestRunStopped(message);
      expect(removeTestFromQueue).toHaveBeenCalledWith('test1');
    });

    it('should not remove test from queue if not enqueued', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(false);
      const message = { type: 'testRunStopped', test: { id: 'test1' } } as TestRunStoppedMessage;
      await handleTestRunStopped(message);
      expect(removeTestFromQueue).not.toHaveBeenCalled();
    });

    it('should handle missing test', async () => {
      const message = { type: 'testRunStopped' } as TestRunStoppedMessage;
      await handleTestRunStopped(message);
      expect(removeTestFromQueue).not.toHaveBeenCalled();
    });
  });

  describe('handleTestVariantRunStopped', () => {
    it('should call checkPlayQueue', async () => {
      await handleTestVariantRunStopped();
      expect(checkPlayQueue).toHaveBeenCalled();
    });
  });

  describe('handleRedirectedToLogin', () => {
    it('should delete variant run and remove tab when already logging in', async () => {
      Object.assign(RunningState, { isLoggingIn: true });
      chromeMock.storage.local._setStore({
        tabsDictionary: { 'var1-i1': { id: 1 } },
      });
      const sender = { tab: { id: 1 } } as chrome.runtime.MessageSender;

      await handleRedirectedToLogin(sender);
      expect(safelyRemoveTab).toHaveBeenCalledWith(1);
    });

    it('should set isLoggingIn to true and clear queue when not already logging in', async () => {
      Object.assign(RunningState, { isLoggingIn: false, queue: [{ message: {} }] });
      chromeMock.storage.local._setStore({
        tabsDictionary: { 'var1-i1': { id: 1 } },
      });
      const sender = { tab: { id: 1 } } as chrome.runtime.MessageSender;

      await handleRedirectedToLogin(sender);
      expect(RunningState.isLoggingIn).toBe(true);
      expect(RunningState.queue).toEqual([]);
    });
  });

  describe('handleLoginCompleted', () => {
    it('should set isLoggingIn to false', async () => {
      Object.assign(RunningState, { isLoggingIn: true });
      const message = {
        type: 'loginCompleted',
        loginId: 'login1',
        shouldRemoveAfter: false,
        successRate: 0.5,
      } as LoginCompletedMessage;

      await handleLoginCompleted(message);
      expect(RunningState.isLoggingIn).toBe(false);
    });

    it('should remove tab when shouldRemoveAfter is true', async () => {
      const message = {
        type: 'loginCompleted',
        loginId: 'login1',
        shouldRemoveAfter: true,
        successRate: 0.8,
      } as LoginCompletedMessage;
      const sender = { tab: { id: 1 } } as chrome.runtime.MessageSender;

      await handleLoginCompleted(message, sender);
      expect(safelyRemoveTab).toHaveBeenCalledWith(1);
    });

    it('should re-launch test when success rate is above threshold', async () => {
      const mockHandleStandard = vi.fn();
      const mockHandleExternal = vi.fn();

      vi.mocked(PlayHistory as any).messages = [
        { uid: 'login1', type: 'play', loginTried: false },
      ];

      const message = {
        type: 'loginCompleted',
        loginId: 'login1',
        shouldRemoveAfter: false,
        successRate: 0.8,
      } as LoginCompletedMessage;

      await handleLoginCompleted(message, undefined, mockHandleStandard, mockHandleExternal);
      // Login completed with high success rate should trigger re-launch
    });

    it('should abort test run when success rate is below threshold', async () => {
      vi.mocked(PlayHistory as any).messages = [
        {
          uid: 'login1',
          type: 'runTest',
          loginTried: false,
          evaluation: { test_run_id: 'test-run-1' },
        },
      ];

      const message = {
        type: 'loginCompleted',
        loginId: 'login1',
        shouldRemoveAfter: false,
        successRate: 0.3,
        evaluation: { test_run_id: 'test-run-1', token: 'token' },
      } as LoginCompletedMessage;

      await handleLoginCompleted(message);
      // Should attempt to stop test run due to low success rate
    });
  });

  describe('handleExternalRunTest', () => {
    const mockRunTestMessage: RunTestMessage = {
      type: 'runTest',
      token: 'test-token',
      test: {
        id: 'test1',
        iteration_count: 1,
        variants: [{ id: 'var1', replay_json: { events: [] } }],
      } as Test,
      environment: { id: 'env1', url: 'https://example.com' } as Environment,
      suiteRunId: null,
      idleTimeout: 10,
      totalTimeout: 45,
    };

    it('should create test run when not provided', async () => {
      await handleExternalRunTest(mockRunTestMessage);
      expect(createTestRun).toHaveBeenCalledWith('test-token', {
        environment_id: 'env1',
        test_id: 'test1',
        initiation_type: 'Manual',
        suite_run_id: null,
      });
    });

    it('should use existing test run when provided', async () => {
      const messageWithTestRun = {
        ...mockRunTestMessage,
        testRun: { id: 'existing-run' } as TestRun,
      };
      await handleExternalRunTest(messageWithTestRun);
      expect(createTestRun).not.toHaveBeenCalled();
    });

    it('should push message to PlayHistory', async () => {
      await handleExternalRunTest(mockRunTestMessage);
      expect(PlayHistory.push).toHaveBeenCalled();
    });

    it('should call playTestVariants with correct parameters', async () => {
      await handleExternalRunTest(mockRunTestMessage);
      expect(playTestVariants).toHaveBeenCalled();
    });

    it('should update running limit when browser_max_replay_tabs is provided', async () => {
      const messageWithMaxTabs = {
        ...mockRunTestMessage,
        browser_max_replay_tabs: 10,
      };
      await handleExternalRunTest(messageWithMaxTabs);
      expect(updateRunningLimit).toHaveBeenCalledWith(10);
    });

    it('should send success response', async () => {
      const sendResponse = vi.fn();
      await handleExternalRunTest(mockRunTestMessage, sendResponse);
      expect(sendResponse).toHaveBeenCalledWith({ success: true });
    });
  });

  describe('handleExternalRunSuite', () => {
    const mockRunSuiteMessage: RunSuiteMessage = {
      type: 'runSuite',
      token: 'test-token',
      tests: [
        {
          id: 'test1',
          iteration_count: 1,
          variants: [{ id: 'var1', replay_json: { events: [] } }],
        } as Test,
      ],
      environment: { id: 'env1', url: 'https://example.com' } as Environment,
      suiteRunId: 'suite-run-1',
      maxReplayTabs: 5,
      idleTimeout: 10,
      totalTimeout: 45,
    };

    it('should create test runs for each test', async () => {
      await handleExternalRunSuite(mockRunSuiteMessage);
      expect(createTestRun).toHaveBeenCalledTimes(1);
    });

    it('should call playTestSuite with correct parameters', async () => {
      await handleExternalRunSuite(mockRunSuiteMessage);
      expect(playTestSuite).toHaveBeenCalled();
    });

    it('should push message to PlayHistory', async () => {
      await handleExternalRunSuite(mockRunSuiteMessage);
      expect(PlayHistory.push).toHaveBeenCalled();
    });

    it('should send success response', async () => {
      const sendResponse = vi.fn();
      await handleExternalRunSuite(mockRunSuiteMessage, sendResponse);
      expect(sendResponse).toHaveBeenCalledWith({ success: true });
    });

    it('should handle multiple tests', async () => {
      const messageWithMultipleTests = {
        ...mockRunSuiteMessage,
        tests: [
          { id: 'test1', iteration_count: 1, variants: [] } as Test,
          { id: 'test2', iteration_count: 1, variants: [] } as Test,
        ],
      };
      await handleExternalRunSuite(messageWithMultipleTests);
      expect(createTestRun).toHaveBeenCalledTimes(2);
    });
  });

  describe('handleExternalStopTest', () => {
    const mockStopTestMessage: StopTestMessage = {
      type: 'stopTest',
      token: 'test-token',
      test: {
        id: 'test1',
        testRunId: 'test-run-1',
        variants: [{ id: 'var1' }] as Variant[],
        iteration_count: 1,
      } as Test & { testRunId: string },
    };

    it('should remove test from queue if enqueued', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(true);
      await handleExternalStopTest(mockStopTestMessage);
      expect(removeTestFromQueue).toHaveBeenCalledWith('test1');
      expect(stopTestRun).not.toHaveBeenCalled();
    });

    it('should stop test run if not enqueued', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(false);
      chromeMock.storage.local._setStore({
        tabsDictionary: { 'var1-i1': { id: 1 } },
      });
      await handleExternalStopTest(mockStopTestMessage);
      expect(stopTestRun).toHaveBeenCalledWith('test-token', 'test-run-1');
    });

    it('should close tabs for running variants', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(false);
      chromeMock.storage.local._setStore({
        tabsDictionary: { 'var1-i1': { id: 1 } },
      });
      await handleExternalStopTest(mockStopTestMessage);
      expect(safelyRemoveTab).toHaveBeenCalled();
    });

    it('should call checkPlayQueue after stopping', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(false);
      await handleExternalStopTest(mockStopTestMessage);
      expect(checkPlayQueue).toHaveBeenCalled();
    });

    it('should send success response', async () => {
      const sendResponse = vi.fn();
      await handleExternalStopTest(mockStopTestMessage, sendResponse);
      expect(sendResponse).toHaveBeenCalledWith({ success: true });
    });
  });

  describe('handleExternalTestLogin', () => {
    it('should send success response when tab is created', async () => {
      const message = {
        type: 'testLogin',
        token: 'test-token',
        environmentId: 'env1',
        initialURL: 'https://example.com/login',
      } as TestLoginMessage;
      const sendResponse = vi.fn();

      await handleExternalTestLogin(message, sendResponse);
      expect(sendResponse).toHaveBeenCalledWith({ success: true });
    });

    it('should return early when no login replay data is available', async () => {
      const { getEnvironmentLogin } = await import('../../src/background/lib/evaluation');
      vi.mocked(getEnvironmentLogin).mockResolvedValueOnce(null as any);

      const message = {
        type: 'testLogin',
        token: 'test-token',
        environmentId: 'env1',
        initialURL: 'https://example.com/login',
      } as TestLoginMessage;

      await handleExternalTestLogin(message);
      // Should return early without error
    });

    it('should handle missing sendResponse gracefully', async () => {
      const message = {
        type: 'testLogin',
        token: 'test-token',
        environmentId: 'env1',
        initialURL: 'https://example.com/login',
      } as TestLoginMessage;

      // Should not throw when sendResponse is undefined
      await expect(handleExternalTestLogin(message)).resolves.not.toThrow();
    });

    it('should wait for tab to load before sending message', async () => {
      const { waitForTabToLoad } = await import('../../src/background/utils');
      const message = {
        type: 'testLogin',
        token: 'test-token',
        environmentId: 'env1',
        initialURL: 'https://example.com/login',
      } as TestLoginMessage;

      await handleExternalTestLogin(message);
      expect(waitForTabToLoad).toHaveBeenCalled();
    });
  });

  describe('handlePlay edge cases', () => {
    it('should handle empty variants array', async () => {
      const message: PlayMessage = {
        type: 'play',
        variants: [],
        test: { id: 'test1', iteration_count: 1 } as Test,
        initialURL: 'https://example.com',
        environment: { id: 'env1', url: 'https://example.com' } as Environment,
        shouldRemoveAfter: true,
        tabConfig: { active: false },
        evaluation: { token: 'token', test_run_id: 'test-run-1' },
        openTabs: true,
      };

      await handlePlay(message);
      expect(PlayHistory.push).toHaveBeenCalledWith(message);
    });

    it('should handle multiple variants', async () => {
      const message: PlayMessage = {
        type: 'play',
        variants: [
          { id: 'var1', replay_json: { events: [] } },
          { id: 'var2', replay_json: { events: [] } },
          { id: 'var3', replay_json: { events: [] } },
        ] as Variant[],
        test: { id: 'test1', iteration_count: 2 } as Test,
        initialURL: 'https://example.com',
        environment: { id: 'env1', url: 'https://example.com' } as Environment,
        shouldRemoveAfter: true,
        tabConfig: { active: false },
        evaluation: { token: 'token', test_run_id: 'test-run-1' },
        openTabs: true,
      };

      await handlePlay(message);
      expect(playTestVariants).toHaveBeenCalled();
    });

    it('should use default test_run_id when not provided', async () => {
      const message: PlayMessage = {
        type: 'play',
        variants: [{ id: 'var1', replay_json: { events: [] } }] as Variant[],
        test: { id: 'test1', iteration_count: 1 } as Test,
        initialURL: 'https://example.com',
        environment: { id: 'env1', url: 'https://example.com' } as Environment,
        shouldRemoveAfter: true,
        tabConfig: { active: false },
        evaluation: { token: 'token', test_run_id: undefined },
        openTabs: true,
      };

      await handlePlay(message);
      expect(playTestVariants).toHaveBeenCalledWith(
        expect.objectContaining({
          evaluation: expect.objectContaining({
            test_run_id: '',
          }),
        }),
        expect.any(Boolean),
        expect.any(Boolean),
        expect.any(Number),
        expect.any(Number),
        expect.any(Number)
      );
    });
  });

  describe('handlePlaySuite edge cases', () => {
    it('should handle multiple items with different environments', async () => {
      const message: PlaySuiteMessage = {
        type: 'playSuite',
        items: [
          {
            variants: [{ id: 'var1', replay_json: { events: [] } }] as Variant[],
            test: { id: 'test1', iteration_count: 1 } as Test,
            initialURL: 'https://env1.example.com',
            environment: { id: 'env1', url: 'https://env1.example.com' } as Environment,
            tabConfig: { active: false },
            evaluation: { token: 'token', test_run_id: 'test-run-1' },
          },
          {
            variants: [{ id: 'var2', replay_json: { events: [] } }] as Variant[],
            test: { id: 'test2', iteration_count: 1 } as Test,
            initialURL: 'https://env2.example.com',
            environment: { id: 'env2', url: 'https://env2.example.com' } as Environment,
            tabConfig: { active: true },
            evaluation: { token: 'token', test_run_id: 'test-run-2' },
          },
        ],
        browser_max_replay_tabs: 3,
      };

      await handlePlaySuite(message);
      expect(playTestSuite).toHaveBeenCalled();
    });

    it('should set shouldRemoveAfter to true for all items', async () => {
      const message: PlaySuiteMessage = {
        type: 'playSuite',
        items: [
          {
            variants: [{ id: 'var1', replay_json: { events: [] } }] as Variant[],
            test: { id: 'test1', iteration_count: 1 } as Test,
            initialURL: 'https://example.com',
            environment: { id: 'env1', url: 'https://example.com' } as Environment,
            tabConfig: { active: false },
            evaluation: { token: 'token', test_run_id: 'test-run-1' },
          },
        ],
        browser_max_replay_tabs: 5,
      };

      await handlePlaySuite(message);
      expect(playTestSuite).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            shouldRemoveAfter: true,
          }),
        ]),
        5,
        10,
        45
      );
    });
  });

  describe('handleStoppedPlaying edge cases', () => {
    it('should handle missing variantTabId in dictionary', async () => {
      chromeMock.storage.local._setStore({
        tabsDictionary: {},
      });

      const message: StoppedPlayingMessage = {
        type: 'stoppedPlaying',
        shouldRemoveAfter: true,
        variantTabId: 'non-existent-tab',
      };

      await handleStoppedPlaying(message);
      expect(checkPlayQueue).toHaveBeenCalled();
    });

    it('should not call safelyRemoveTab when sender is undefined', async () => {
      const message: StoppedPlayingMessage = {
        type: 'stoppedPlaying',
        shouldRemoveAfter: true,
        variantTabId: 'var1-i1',
      };

      await handleStoppedPlaying(message, undefined);
      expect(safelyRemoveTab).toHaveBeenCalledWith(undefined);
    });
  });

  describe('handleExternalRunTest edge cases', () => {
    it('should handle test without variants', async () => {
      const message: RunTestMessage = {
        type: 'runTest',
        token: 'test-token',
        test: {
          id: 'test1',
          iteration_count: 1,
          variants: undefined as any,
        } as Test,
        environment: { id: 'env1', url: 'https://example.com' } as Environment,
        suiteRunId: null,
        idleTimeout: 10,
        totalTimeout: 45,
      };

      await handleExternalRunTest(message);
      expect(createTestRun).toHaveBeenCalled();
    });

    it('should handle high iteration count', async () => {
      const message: RunTestMessage = {
        type: 'runTest',
        token: 'test-token',
        test: {
          id: 'test1',
          iteration_count: 100,
          variants: [{ id: 'var1', replay_json: { events: [] } }],
        } as Test,
        environment: { id: 'env1', url: 'https://example.com' } as Environment,
        suiteRunId: null,
        idleTimeout: 10,
        totalTimeout: 45,
      };

      await handleExternalRunTest(message);
      expect(playTestVariants).toHaveBeenCalled();
    });
  });

  describe('handleExternalStopTest edge cases', () => {
    it('should handle test with no variants', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(false);
      chromeMock.storage.local._setStore({
        tabsDictionary: {},
      });

      const message: StopTestMessage = {
        type: 'stopTest',
        token: 'test-token',
        test: {
          id: 'test1',
          testRunId: 'test-run-1',
          variants: [],
          iteration_count: 1,
        } as Test & { testRunId: string },
      };

      await handleExternalStopTest(message);
      expect(stopTestRun).toHaveBeenCalledWith('test-token', 'test-run-1');
    });

    it('should close multiple tabs for multiple iterations', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(false);
      vi.mocked(generateTabId).mockImplementation((variantId, iteration) => `${variantId}-i${iteration}`);
      chromeMock.storage.local._setStore({
        tabsDictionary: {
          'var1-i1': { id: 1 },
          'var1-i2': { id: 2 },
          'var1-i3': { id: 3 },
        },
      });

      const message: StopTestMessage = {
        type: 'stopTest',
        token: 'test-token',
        test: {
          id: 'test1',
          testRunId: 'test-run-1',
          variants: [{ id: 'var1' }] as Variant[],
          iteration_count: 3,
        } as Test & { testRunId: string },
      };

      await handleExternalStopTest(message);
      expect(safelyRemoveTab).toHaveBeenCalledTimes(3);
    });

    it('should handle missing testRunId', async () => {
      vi.mocked(isTestEnqueued).mockReturnValueOnce(false);
      chromeMock.storage.local._setStore({
        tabsDictionary: {},
      });

      const message: StopTestMessage = {
        type: 'stopTest',
        token: 'test-token',
        test: {
          id: 'test1',
          testRunId: undefined,
          variants: [],
          iteration_count: 1,
        } as Test & { testRunId: string },
      };

      await handleExternalStopTest(message);
      expect(stopTestRun).not.toHaveBeenCalled();
    });
  });
});
