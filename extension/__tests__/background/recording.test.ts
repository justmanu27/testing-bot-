import { describe, it, expect, beforeEach, vi } from 'vitest';
import { chromeMock, resetChromeMocks } from '../../__mocks__/chrome';

// Mock the modules before importing
vi.mock('webextension-polyfill', () => ({
  default: chromeMock,
  storage: chromeMock.storage,
  tabs: chromeMock.tabs,
}));

vi.mock('../../src/background/utils', () => ({
  loadTab: vi.fn().mockResolvedValue({ tab: { id: 1 }, variantTabId: null }),
  waitForTabToLoad: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/background/lib/evaluation', () => ({
  createEnvironmentLogin: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('../../src/background/state', () => ({
  lastToken: 'mock-token',
}));

import {
  recordLogin,
  handleRecordLogin,
  handleLoginRecordingReady,
  handleExternalRecordLogin,
} from '../../src/background/handlers/recording';
import { loadTab, waitForTabToLoad } from '../../src/background/utils';
import { createEnvironmentLogin } from '../../src/background/lib/evaluation';

describe('Recording Handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChromeMocks();
  });

  describe('recordLogin', () => {
    it('should load tab with active: true', async () => {
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      
      await recordLogin(message);
      
      expect(loadTab).toHaveBeenCalledWith({
        ...message,
        tabConfig: { active: true },
      });
    });

    it('should wait for tab to load', async () => {
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      
      await recordLogin(message);
      
      expect(waitForTabToLoad).toHaveBeenCalledWith(1);
    });

    it('should send recordLogin message to tab', async () => {
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      
      await recordLogin(message);
      
      expect(chromeMock.tabs.sendMessage).toHaveBeenCalledWith(1, {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      });
    });

    it('should return the tab', async () => {
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      
      const result = await recordLogin(message);
      
      expect(result).toEqual({ id: 1 });
    });

    it('should handle tab without id', async () => {
      vi.mocked(loadTab).mockResolvedValueOnce({
        tab: { id: undefined },
        variantTabId: null,
      });
      
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      
      const result = await recordLogin(message);
      
      expect(chromeMock.tabs.sendMessage).not.toHaveBeenCalled();
      expect(result).toEqual({ id: undefined });
    });
  });

  describe('handleRecordLogin', () => {
    it('should call recordLogin with message', async () => {
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      
      const result = await handleRecordLogin(message);
      
      expect(loadTab).toHaveBeenCalled();
      expect(result).toEqual({ id: 1 });
    });
  });

  describe('handleLoginRecordingReady', () => {
    it('should call createEnvironmentLogin with correct parameters', async () => {
      const recording = [
        { type: 'click', elementPath: [] },
        { type: 'keyup', content: 'test' },
      ];
      const message: LoginRecordingReadyMessage = {
        type: 'loginRecordingReady',
        environmentId: 'env-123',
        recording,
      };
      
      await handleLoginRecordingReady(message);
      
      expect(createEnvironmentLogin).toHaveBeenCalledWith(
        'mock-token',
        'env-123',
        recording
      );
    });

    it('should handle empty recording', async () => {
      const message: LoginRecordingReadyMessage = {
        type: 'loginRecordingReady',
        environmentId: 'env-123',
        recording: [],
      };
      
      await handleLoginRecordingReady(message);
      
      expect(createEnvironmentLogin).toHaveBeenCalledWith(
        'mock-token',
        'env-123',
        []
      );
    });
  });

  describe('handleExternalRecordLogin', () => {
    it('should call recordLogin with message', async () => {
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      
      await handleExternalRecordLogin(message);
      
      expect(loadTab).toHaveBeenCalled();
    });

    it('should respond with success: true when tab is created', async () => {
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      const sendResponse = vi.fn();
      
      await handleExternalRecordLogin(message, sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ success: true });
    });

    it('should respond with success: false when tab is not created', async () => {
      vi.mocked(loadTab).mockResolvedValueOnce({
        tab: undefined as any,
        variantTabId: null,
      });
      
      const message: RecordLoginMessage = {
        type: 'recordLogin',
        initialURL: 'https://example.com/login',
        environmentId: 'env-123',
      };
      const sendResponse = vi.fn();
      
      await handleExternalRecordLogin(message, sendResponse);
      
      expect(sendResponse).toHaveBeenCalledWith({ success: false });
    });
  });
});
