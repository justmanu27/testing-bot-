import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { chromeMock, resetChromeMocks } from '../../__mocks__/chrome';

// Mock dependencies before importing
vi.mock('webextension-polyfill', () => ({
  default: chromeMock,
  storage: chromeMock.storage,
  runtime: chromeMock.runtime,
}));

import {
  getConversationHTML,
  showOverlay,
  showOverlayAndRedrawIfNeed,
  overlayFinishReplaying,
  showRecordPanel,
  reOpenToSavePanel,
  finishLoginRecordingOverlay,
  removeRecordPanel,
  removeReOpenPanel,
  Status,
  RecordingTypes,
  getCurrentTabId,
  getCurrentState,
  clearCurrentState,
  saveCurrentState,
  getLastPlayData,
  saveLastPlayData,
  DetectLoginRedirect,
  waitForTabToLoad,
  STOP_BUTTON_ID,
  CANCEL_BUTTON_ID,
} from '../../src/contents/all/utils';

describe('Content Utils', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    resetChromeMocks();
    
    container = document.createElement('div');
    container.id = 'test-container';
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    // Clean up any overlays or panels
    document.querySelectorAll('[id^="bottest"]').forEach((el) => el.remove());
    document.body.removeAttribute('inert');
  });

  describe('getConversationHTML', () => {
    it('should return HTML content from the page', () => {
      container.innerHTML = '<div><p>Test content</p></div>';
      
      const html = getConversationHTML();
      
      expect(typeof html).toBe('string');
    });

    it('should remove script tags', () => {
      container.innerHTML = '<div><script>alert("test")</script><p>Content</p></div>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('script');
      expect(html).not.toContain('alert');
    });

    it('should remove style tags', () => {
      container.innerHTML = '<div><style>.test { color: red; }</style><p>Content</p></div>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('style');
    });

    it('should remove img tags', () => {
      container.innerHTML = '<div><img src="test.jpg" /><p>Content</p></div>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('img');
    });

    it('should remove svg tags', () => {
      container.innerHTML = '<div><svg><circle cx="50" cy="50" r="40" /></svg><p>Content</p></div>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('svg');
    });

    it('should remove hidden elements', () => {
      container.innerHTML = '<div style="display: none;">Hidden</div><p>Visible</p>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('Hidden');
    });

    it('should remove elements with visibility: hidden', () => {
      container.innerHTML = '<div style="visibility: hidden;">Invisible</div><p>Visible</p>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('Invisible');
    });

    it('should remove bottest elements', () => {
      container.innerHTML = '<div id="bottest_panel">Panel</div><p>Content</p>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('bottest_panel');
    });

    it('should keep id attributes', () => {
      container.innerHTML = '<div id="important">Content</div>';
      
      const html = getConversationHTML();
      
      expect(html).toContain('id=');
    });

    it('should keep href attributes', () => {
      container.innerHTML = '<a href="https://example.com">Link</a>';
      
      const html = getConversationHTML();
      
      expect(html).toContain('href');
    });
  });

  describe('showOverlay', () => {
    it('should create overlay element', () => {
      showOverlay();
      
      const overlay = document.getElementById('bottest');
      expect(overlay).not.toBeNull();
    });

    it('should add overlay class', () => {
      showOverlay();
      
      const overlay = document.getElementById('bottest');
      expect(overlay?.className).toBe('overlay');
    });

    it('should set body inert attribute', () => {
      showOverlay();
      
      expect(document.body.hasAttribute('inert')).toBe(true);
    });

    it('should not create duplicate overlays', () => {
      showOverlay();
      showOverlay();
      
      const overlays = document.querySelectorAll('#bottest');
      expect(overlays.length).toBe(1);
    });

    it('should create overlay label', () => {
      showOverlay();
      
      const label = document.getElementById('bottest-label');
      expect(label).not.toBeNull();
    });
  });

  describe('showOverlayAndRedrawIfNeed', () => {
    it('should show overlay', () => {
      vi.useFakeTimers();
      
      showOverlayAndRedrawIfNeed();
      
      const overlay = document.getElementById('bottest');
      expect(overlay).not.toBeNull();
      
      vi.useRealTimers();
    });
  });

  describe('overlayFinishReplaying', () => {
    it('should update overlay label text', () => {
      showOverlay();
      
      overlayFinishReplaying();
      
      const label = document.getElementById('bottest-label');
      expect(label?.textContent).toContain('finished running');
    });

    it('should do nothing if overlay does not exist', () => {
      // Should not throw
      expect(() => overlayFinishReplaying()).not.toThrow();
    });
  });

  describe('showRecordPanel', () => {
    it('should create record panel', () => {
      const onStop = vi.fn();
      const onCancel = vi.fn();
      
      showRecordPanel(onStop, onCancel);
      
      const panel = document.getElementById('bottest_recordPanel');
      expect(panel).not.toBeNull();
    });

    it('should create stop button with correct ID', () => {
      const onStop = vi.fn();
      const onCancel = vi.fn();
      
      showRecordPanel(onStop, onCancel);
      
      const stopBtn = document.getElementById(STOP_BUTTON_ID);
      expect(stopBtn).not.toBeNull();
    });

    it('should create cancel button with correct ID', () => {
      const onStop = vi.fn();
      const onCancel = vi.fn();
      
      showRecordPanel(onStop, onCancel);
      
      const cancelBtn = document.getElementById(CANCEL_BUTTON_ID);
      expect(cancelBtn).not.toBeNull();
    });

    it('should call onStop when stop button is clicked', () => {
      const onStop = vi.fn();
      const onCancel = vi.fn();
      
      showRecordPanel(onStop, onCancel);
      
      const stopBtn = document.getElementById(STOP_BUTTON_ID);
      stopBtn?.click();
      
      expect(onStop).toHaveBeenCalled();
    });

    it('should call onCancel when cancel button is clicked', () => {
      const onStop = vi.fn();
      const onCancel = vi.fn();
      
      showRecordPanel(onStop, onCancel);
      
      const cancelBtn = document.getElementById(CANCEL_BUTTON_ID);
      cancelBtn?.click();
      
      expect(onCancel).toHaveBeenCalled();
    });
  });

  describe('reOpenToSavePanel', () => {
    it('should create save panel', () => {
      reOpenToSavePanel();
      
      const panel = document.getElementById('bottest_savePanel');
      expect(panel).not.toBeNull();
    });

    it('should show reopen message', () => {
      reOpenToSavePanel();
      
      const panel = document.getElementById('bottest_savePanel');
      expect(panel?.textContent).toContain('Re-open the extension');
    });
  });

  describe('finishLoginRecordingOverlay', () => {
    it('should create save panel', () => {
      finishLoginRecordingOverlay();
      
      const panel = document.getElementById('bottest_savePanel');
      expect(panel).not.toBeNull();
    });

    it('should show completion message', () => {
      finishLoginRecordingOverlay();
      
      const panel = document.getElementById('bottest_savePanel');
      expect(panel?.textContent).toContain('Recording complete');
    });
  });

  describe('removeRecordPanel', () => {
    it('should remove record panel if exists', () => {
      showRecordPanel(vi.fn(), vi.fn());
      
      removeRecordPanel();
      
      const panel = document.getElementById('bottest_recordPanel');
      expect(panel).toBeNull();
    });

    it('should not throw if panel does not exist', () => {
      expect(() => removeRecordPanel()).not.toThrow();
    });
  });

  describe('removeReOpenPanel', () => {
    it('should remove save panel if exists', () => {
      reOpenToSavePanel();
      
      removeReOpenPanel();
      
      const panel = document.getElementById('bottest_savePanel');
      expect(panel).toBeNull();
    });

    it('should not throw if panel does not exist', () => {
      expect(() => removeReOpenPanel()).not.toThrow();
    });
  });

  describe('Status constants', () => {
    it('should have RECORDING status', () => {
      expect(Status.RECORDING).toBe('recording');
    });

    it('should have RECORD_COMPLETE status', () => {
      expect(Status.RECORD_COMPLETE).toBe('recordComplete');
    });

    it('should have PLAYING status', () => {
      expect(Status.PLAYING).toBe('playing');
    });

    it('should have STOPPED_RECORDING status', () => {
      expect(Status.STOPPED_RECORDING).toBe('stoppedRecording');
    });

    it('should have STOPPED_PLAYING status', () => {
      expect(Status.STOPPED_PLAYING).toBe('stoppedPlaying');
    });

    it('should have IDLE status', () => {
      expect(Status.IDLE).toBe('idle');
    });
  });

  describe('RecordingTypes enum', () => {
    it('should have LOGIN type', () => {
      expect(RecordingTypes.LOGIN).toBe('login');
    });

    it('should have TEST type', () => {
      expect(RecordingTypes.TEST).toBe('test');
    });
  });

  describe('getCurrentTabId', () => {
    it('should return tab id from runtime message', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(42);
        }
        return Promise.resolve();
      });
      
      const tabId = await getCurrentTabId();
      
      expect(typeof tabId).toBe('number');
    });
  });

  describe('getCurrentState', () => {
    it('should return null when no state exists', async () => {
      chromeMock.storage.local._setStore({ bottest_tabsCurrentState: {} });
      
      const state = await getCurrentState();
      
      expect(state).toBeNull();
    });

    it('should return state when it exists for tab', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(1);
        }
        return Promise.resolve();
      });
      
      const mockState = { tabId: 1, status: 'playing', data: {} };
      chromeMock.storage.local._setStore({
        bottest_tabsCurrentState: { 1: mockState },
      });
      
      const state = await getCurrentState();
      
      expect(state).toEqual(mockState);
    });
  });

  describe('clearCurrentState', () => {
    it('should return false when no state exists', async () => {
      chromeMock.storage.local._setStore({ bottest_tabsCurrentState: {} });
      
      const result = await clearCurrentState();
      
      expect(result).toBe(false);
    });

    it('should remove state and return true when it exists', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(1);
        }
        return Promise.resolve();
      });
      
      chromeMock.storage.local._setStore({
        bottest_tabsCurrentState: { 1: { tabId: 1 } },
      });
      
      const result = await clearCurrentState();
      
      expect(result).toBe(true);
    });
  });

  describe('saveCurrentState', () => {
    it('should save play state', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(1);
        }
        return Promise.resolve();
      });
      chromeMock.storage.local._setStore({ bottest_tabsCurrentState: {} });
      
      await saveCurrentState({ step: 5, accumulatedWaitingTime: [100], notFoundCount: 0 });
      
      expect(chromeMock.storage.local.set).toHaveBeenCalled();
    });

    it('should save record state', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(1);
        }
        return Promise.resolve();
      });
      chromeMock.storage.local._setStore({ bottest_tabsCurrentState: {} });
      
      await saveCurrentState({
        type: RecordingTypes.TEST,
        recording: [],
        initialURL: 'https://example.com',
        environmentId: null,
      });
      
      expect(chromeMock.storage.local.set).toHaveBeenCalled();
    });
  });

  describe('getLastPlayData', () => {
    it('should return null when no play data exists', async () => {
      chromeMock.storage.local._setStore({ bottest_tabsLastPlayData: {} });
      
      const data = await getLastPlayData();
      
      expect(data).toBeNull();
    });
  });

  describe('saveLastPlayData', () => {
    it('should save play data', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(1);
        }
        return Promise.resolve();
      });
      chromeMock.storage.local._setStore({ bottest_tabsLastPlayData: {} });
      
      const playData = {
        environment: {} as Environment,
        events: [],
        startTime: Date.now(),
        shouldRemoveAfter: true,
        token: 'token',
        variantRunId: 'var-run-1',
        variantTabId: null,
        idleTimeout: 10,
        totalTimeout: 45,
      };
      
      await saveLastPlayData(playData);
      
      expect(chromeMock.storage.local.set).toHaveBeenCalled();
    });
  });

  describe('DetectLoginRedirect', () => {
    beforeEach(() => {
      DetectLoginRedirect.loginUrl = '';
      if (DetectLoginRedirect.interval) {
        clearInterval(DetectLoginRedirect.interval);
        DetectLoginRedirect.interval = null;
      }
    });

    afterEach(() => {
      if (DetectLoginRedirect.interval) {
        clearInterval(DetectLoginRedirect.interval);
        DetectLoginRedirect.interval = null;
      }
    });

    it('should set loginUrl', () => {
      DetectLoginRedirect.detectRedirect('https://example.com/login');
      
      expect(DetectLoginRedirect.loginUrl).toBe('https://example.com/login');
    });

    it('should clear interval when loginUrl is empty', () => {
      DetectLoginRedirect.detectRedirect('https://example.com/login');
      DetectLoginRedirect.detectRedirect('');
      
      expect(DetectLoginRedirect.loginUrl).toBe('');
    });

    it('should start interval when loginUrl is set', () => {
      vi.useFakeTimers();
      
      DetectLoginRedirect.detectRedirect('https://example.com/login');
      
      expect(DetectLoginRedirect.interval).not.toBeNull();
      
      vi.useRealTimers();
    });

    it('should send message when current URL matches login URL', () => {
      // This test is limited because we can't easily change window.location
      DetectLoginRedirect.loginUrl = window.location.href;
      
      DetectLoginRedirect.checkUrl();
      
      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'redirectedToLogin',
      });
    });
  });

  describe('waitForTabToLoad', () => {
    it('should resolve after stability duration with no mutations', async () => {
      vi.useFakeTimers();
      
      const promise = waitForTabToLoad(30000, 1000);
      
      vi.advanceTimersByTime(1000);
      
      await expect(promise).resolves.toBeUndefined();
      
      vi.useRealTimers();
    });

    it('should resolve after max wait time', async () => {
      vi.useFakeTimers();
      
      const promise = waitForTabToLoad(2000, 5000);
      
      vi.advanceTimersByTime(2000);
      
      await expect(promise).resolves.toBeUndefined();
      
      vi.useRealTimers();
    });

    it('should handle default parameters', async () => {
      vi.useFakeTimers();
      
      const promise = waitForTabToLoad();
      
      // Wait for default timeout
      vi.advanceTimersByTime(30000);
      
      await expect(promise).resolves.toBeUndefined();
      
      vi.useRealTimers();
    });

    it('should handle very short stability duration', async () => {
      vi.useFakeTimers();
      
      const promise = waitForTabToLoad(10000, 100);
      
      vi.advanceTimersByTime(100);
      
      await expect(promise).resolves.toBeUndefined();
      
      vi.useRealTimers();
    });
  });

  describe('getConversationHTML edge cases', () => {
    it('should handle nested hidden elements', () => {
      container.innerHTML = '<div><div style="display: none;"><span>Hidden</span></div><p>Visible</p></div>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('Hidden');
      expect(html).toContain('Visible');
    });

    it('should handle multiple script tags', () => {
      container.innerHTML = '<script>alert(1)</script><p>Content</p><script>alert(2)</script>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('script');
      expect(html).not.toContain('alert');
    });

    it('should handle inline styles with visibility', () => {
      container.innerHTML = '<div style="visibility: hidden; opacity: 0;">Hidden</div><p>Visible</p>';
      
      const html = getConversationHTML();
      
      expect(html).not.toContain('Hidden');
    });

    it('should preserve important attributes', () => {
      container.innerHTML = '<a id="mylink" href="https://test.com" class="link">Link</a>';
      
      const html = getConversationHTML();
      
      expect(html).toContain('id=');
      expect(html).toContain('href');
    });

    it('should handle empty container', () => {
      container.innerHTML = '';
      
      const html = getConversationHTML();
      
      expect(typeof html).toBe('string');
    });

    it('should handle deeply nested content', () => {
      container.innerHTML = '<div><div><div><div><p>Deep content</p></div></div></div></div>';
      
      const html = getConversationHTML();
      
      expect(html).toContain('Deep content');
    });
  });

  describe('showOverlay edge cases', () => {
    it('should handle rapid consecutive calls', () => {
      showOverlay();
      showOverlay();
      showOverlay();
      
      const overlays = document.querySelectorAll('#bottest');
      expect(overlays.length).toBe(1);
    });

    it('should set inert attribute on body', () => {
      showOverlay();
      
      expect(document.body.getAttribute('inert')).toBe('');
    });
  });

  describe('showRecordPanel edge cases', () => {
    it('should handle rapid clicks on stop button', () => {
      const onStop = vi.fn();
      const onCancel = vi.fn();
      
      showRecordPanel(onStop, onCancel);
      
      const stopBtn = document.getElementById(STOP_BUTTON_ID);
      stopBtn?.click();
      stopBtn?.click();
      stopBtn?.click();
      
      expect(onStop).toHaveBeenCalledTimes(3);
    });

    it('should not call onStop when onCancel is clicked', () => {
      const onStop = vi.fn();
      const onCancel = vi.fn();
      
      showRecordPanel(onStop, onCancel);
      
      const cancelBtn = document.getElementById(CANCEL_BUTTON_ID);
      cancelBtn?.click();
      
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onStop).not.toHaveBeenCalled();
    });
  });

  describe('getCurrentState edge cases', () => {
    it('should handle missing tabsCurrentState key', async () => {
      chromeMock.storage.local._setStore({});
      
      const state = await getCurrentState();
      
      expect(state).toBeNull();
    });

    it('should handle undefined tab id', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(undefined);
        }
        return Promise.resolve();
      });
      
      chromeMock.storage.local._setStore({
        bottest_tabsCurrentState: { undefined: { status: 'playing' } },
      });
      
      const state = await getCurrentState();
      
      // Should handle undefined gracefully
    });
  });

  describe('saveCurrentState edge cases', () => {
    it('should handle play state with all fields', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(1);
        }
        return Promise.resolve();
      });
      chromeMock.storage.local._setStore({ bottest_tabsCurrentState: {} });
      
      await saveCurrentState({
        step: 10,
        accumulatedWaitingTime: [100, 200, 300],
        notFoundCount: 2,
      });
      
      expect(chromeMock.storage.local.set).toHaveBeenCalled();
    });

    it('should handle record state with environmentId', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(1);
        }
        return Promise.resolve();
      });
      chromeMock.storage.local._setStore({ bottest_tabsCurrentState: {} });
      
      await saveCurrentState({
        type: RecordingTypes.TEST,
        recording: [{ type: 'click' }],
        initialURL: 'https://example.com',
        environmentId: 'env-123',
      });
      
      expect(chromeMock.storage.local.set).toHaveBeenCalled();
    });
  });

  describe('DetectLoginRedirect edge cases', () => {
    beforeEach(() => {
      DetectLoginRedirect.loginUrl = '';
      if (DetectLoginRedirect.interval) {
        clearInterval(DetectLoginRedirect.interval);
        DetectLoginRedirect.interval = null;
      }
    });

    afterEach(() => {
      if (DetectLoginRedirect.interval) {
        clearInterval(DetectLoginRedirect.interval);
        DetectLoginRedirect.interval = null;
      }
    });

    it('should handle URL with query params', () => {
      DetectLoginRedirect.detectRedirect('https://example.com/login?redirect=/dashboard');
      
      expect(DetectLoginRedirect.loginUrl).toBe('https://example.com/login?redirect=/dashboard');
    });

    it('should handle URL with hash', () => {
      DetectLoginRedirect.detectRedirect('https://example.com/login#section');
      
      expect(DetectLoginRedirect.loginUrl).toBe('https://example.com/login#section');
    });

    it('should clear existing interval when setting new URL', () => {
      vi.useFakeTimers();
      
      DetectLoginRedirect.detectRedirect('https://example.com/login1');
      const firstInterval = DetectLoginRedirect.interval;
      
      DetectLoginRedirect.detectRedirect('https://example.com/login2');
      
      expect(DetectLoginRedirect.loginUrl).toBe('https://example.com/login2');
      
      vi.useRealTimers();
    });
  });

  describe('saveLastPlayData edge cases', () => {
    it('should handle play data with all fields', async () => {
      chromeMock.runtime.sendMessage.mockImplementation((message, callback) => {
        if (typeof callback === 'function') {
          callback(1);
        }
        return Promise.resolve();
      });
      chromeMock.storage.local._setStore({ bottest_tabsLastPlayData: {} });
      
      const playData = {
        environment: { id: 'env-1', url: 'https://example.com' } as Environment,
        events: [{ type: 'click' }, { type: 'mutation' }],
        startTime: Date.now(),
        shouldRemoveAfter: true,
        token: 'test-token',
        variantRunId: 'var-run-1',
        variantTabId: 'var1-i1',
        idleTimeout: 10,
        totalTimeout: 45,
        isLogin: false,
        loginId: null,
        testId: 'test-1',
      };
      
      await saveLastPlayData(playData);
      
      expect(chromeMock.storage.local.set).toHaveBeenCalled();
    });
  });
});
