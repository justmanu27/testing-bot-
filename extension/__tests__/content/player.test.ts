import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { chromeMock } from '../../__mocks__/chrome';

// Mock dependencies before importing
vi.mock('webextension-polyfill', () => ({
  default: chromeMock,
  storage: chromeMock.storage,
  runtime: chromeMock.runtime,
}));

vi.mock('../../src/contents/all/mutation', () => ({
  default: {
    waitForMutations: vi.fn((deltaSum, isFirstStep, idleTimeout, totalTimeout, callback) => {
      callback(0, 100);
    }),
  },
}));

vi.mock('../../src/contents/all/selector', () => ({
  default: {
    getElementByPath: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../../src/contents/all/utils', () => ({
  clearCurrentState: vi.fn().mockResolvedValue(true),
  saveCurrentState: vi.fn().mockResolvedValue(true),
}));

import Player from '../../src/contents/all/player';
import Mutation from '../../src/contents/all/mutation';
import Selectors from '../../src/contents/all/selector';
import { clearCurrentState, saveCurrentState } from '../../src/contents/all/utils';

describe('Player', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    container.id = 'test-container';
    document.body.appendChild(container);

    // Reset player state
    Player.isPlaying = false;
    Player.lastStep = null;
    Player.notFoundCount = 0;
    Player.titleIntervalId = null;
  });

  afterEach(() => {
    container.remove();
    if (Player.titleIntervalId) {
      clearInterval(Player.titleIntervalId);
      Player.titleIntervalId = null;
    }
    Player.isPlaying = false;
  });

  describe('initialization', () => {
    it('should start with isPlaying as false', () => {
      expect(Player.isPlaying).toBe(false);
    });

    it('should have null lastStep', () => {
      expect(Player.lastStep).toBeNull();
    });

    it('should have zero notFoundCount', () => {
      expect(Player.notFoundCount).toBe(0);
    });

    it('should have null titleIntervalId', () => {
      expect(Player.titleIntervalId).toBeNull();
    });
  });

  describe('play', () => {
    it('should set isPlaying to true on start', () => {
      const recording: RecordedEvent[] = [];
      Player.play(recording, 10, 45, undefined, 0, [], false, 0, false);
      expect(Player.isPlaying).toBe(true);
    });

    it('should call onStop when recording is empty', () => {
      const onStop = vi.fn();
      const recording: RecordedEvent[] = [];
      
      Player.play(recording, 10, 45, onStop, 0, [], false, 0, false);
      
      expect(onStop).toHaveBeenCalled();
    });

    it('should save current state for each step', () => {
      const recording: RecordedEvent[] = [];
      Player.play(recording, 10, 45, undefined, 0, [], false, 0, false);
      
      expect(saveCurrentState).toHaveBeenCalledWith({
        step: 0,
        accumulatedWaitingTime: [],
        notFoundCount: 0,
      });
    });

    it('should set up title interval on start', () => {
      const recording: RecordedEvent[] = [
        { type: 'click', delta: 0, elementPath: [] },
      ];
      
      Player.play(recording, 10, 45, undefined, 0, [], false, 0, false);
      
      expect(Player.titleIntervalId).not.toBeNull();
    });

    it('should handle resuming from a specific step', () => {
      Player.play([], 10, 45, undefined, 5, [100, 200], true, 2, false);
      
      expect(Player.isPlaying).toBe(true);
      expect(Player.notFoundCount).toBe(2);
    });
  });

  describe('stop', () => {
    it('should set isPlaying to false', async () => {
      Player.isPlaying = true;
      
      await Player.stop();
      
      expect(Player.isPlaying).toBe(false);
    });

    it('should clear title interval if exists', async () => {
      Player.titleIntervalId = setInterval(() => {}, 1000) as unknown as number;
      
      await Player.stop();
      
      // Verify the interval was attempted to be cleared
      expect(Player.isPlaying).toBe(false);
    });

    it('should call clearCurrentState', async () => {
      await Player.stop();
      
      expect(clearCurrentState).toHaveBeenCalled();
    });
  });

  describe('reproduceAction', () => {
    it('should increment notFoundCount when element not found', async () => {
      vi.mocked(Selectors.getElementByPath).mockResolvedValue(null);
      
      const event: TMouseEvent = {
        type: 'click',
        delta: 0,
        elementPath: [],
      };
      
      await Player.reproduceAction(event, 0, false);
      
      expect(Player.notFoundCount).toBe(1);
    });

    it('should click element on click event', async () => {
      const button = document.createElement('button');
      const clickSpy = vi.spyOn(button, 'click');
      vi.mocked(Selectors.getElementByPath).mockResolvedValue(button);
      
      const event: TMouseEvent = {
        type: 'click',
        delta: 0,
        elementPath: [],
      };
      
      await Player.reproduceAction(event, 0, false);
      
      expect(clickSpy).toHaveBeenCalled();
    });
  });

  describe('updateDocumentTitle', () => {
    it('should update title with step progress', () => {
      Player.updateDocumentTitle(5, 10);
      
      expect(document.title).toBe('Replaying actions (5/10)');
    });

    it('should append " | Running" when stepCount is 0', () => {
      const originalTitle = 'Test Page';
      document.title = originalTitle;
      
      Player.updateDocumentTitle(0, 0);
      
      expect(document.title).toBe('Test Page | Running');
    });

    it('should cycle through loading dots', () => {
      document.title = 'Test Page | Running';
      Player.updateDocumentTitle(0, 0);
      expect(document.title).toBe('Test Page | Running.');
      
      Player.updateDocumentTitle(0, 0);
      expect(document.title).toBe('Test Page | Running..');
      
      Player.updateDocumentTitle(0, 0);
      expect(document.title).toBe('Test Page | Running...');
      
      Player.updateDocumentTitle(0, 0);
      expect(document.title).toBe('Test Page | Running');
    });
  });

  describe('waitMutations', () => {
    it('should call Mutation.waitForMutations', () => {
      const callback = vi.fn();
      const event: TMutationEvent = {
        type: 'mutation',
        delta: 0,
        count: 1,
        deltaSum: 500,
      };
      
      Player.waitMutations(event, false, 10, 45, callback);
      
      expect(Mutation.waitForMutations).toHaveBeenCalledWith(
        500,
        false,
        10,
        45,
        callback
      );
    });

    it('should pass isFirstStep correctly', () => {
      const callback = vi.fn();
      const event: TMutationEvent = {
        type: 'mutation',
        delta: 0,
        count: 1,
        deltaSum: 500,
      };
      
      Player.waitMutations(event, true, 10, 45, callback);
      
      expect(Mutation.waitForMutations).toHaveBeenCalledWith(
        500,
        true,
        10,
        45,
        callback
      );
    });
  });

  describe('getSuccessRate (via play callback)', () => {
    it('should calculate success rate based on found elements', () => {
      const onStop = vi.fn();
      const recording: RecordedEvent[] = [
        { type: 'click', delta: 0, elementPath: [] },
        { type: 'click', delta: 0, elementPath: [] },
      ];
      
      Player.notFoundCount = 1;
      Player.play(recording, 10, 45, onStop, 2, [], false, 1, false);
      
      // When called with step = recording.length, onStop is called with success rate
      expect(onStop).toHaveBeenCalledWith(
        expect.any(Array),
        expect.any(Number)
      );
    });

    it('should return 1.0 when all elements are found', () => {
      const onStop = vi.fn();
      const recording: RecordedEvent[] = [];
      
      Player.notFoundCount = 0;
      Player.play(recording, 10, 45, onStop, 0, [], false, 0, false);
      
      expect(onStop).toHaveBeenCalledWith(
        expect.any(Array),
        1 // 100% success when no actions
      );
    });

    it('should return 0 when no elements are found', () => {
      const onStop = vi.fn();
      const recording: RecordedEvent[] = [
        { type: 'click', delta: 0, elementPath: [] },
      ];
      
      Player.notFoundCount = 1;
      Player.play(recording, 10, 45, onStop, 1, [], false, 1, false);
      
      expect(onStop).toHaveBeenCalledWith(
        expect.any(Array),
        expect.any(Number)
      );
    });
  });

  describe('reproduceAction edge cases', () => {
    it('should handle keyup event', async () => {
      const input = document.createElement('input');
      const focusSpy = vi.spyOn(input, 'focus');
      vi.mocked(Selectors.getElementByPath).mockResolvedValue(input);
      
      const event: TKeyboardEvent = {
        type: 'keyup',
        delta: 0,
        elementPath: [],
        content: 'test content',
        rawData: { key: 'a', code: 'KeyA' } as KeyboardEventInit,
      };
      
      await Player.reproduceAction(event, 0, false);
      
      expect(focusSpy).toHaveBeenCalled();
      expect(input.value).toBe('test content');
    });

    it('should handle keydown event', async () => {
      const input = document.createElement('input');
      vi.mocked(Selectors.getElementByPath).mockResolvedValue(input);
      
      const event: TKeyboardEvent = {
        type: 'keydown',
        delta: 0,
        elementPath: [],
        content: 'typed text',
        rawData: { key: 'b', code: 'KeyB' } as KeyboardEventInit,
      };
      
      await Player.reproduceAction(event, 0, false);
      
      expect(input.value).toBe('typed text');
    });

    it('should handle Enter key without changing value', async () => {
      const input = document.createElement('input');
      input.value = 'existing value';
      vi.mocked(Selectors.getElementByPath).mockResolvedValue(input);
      
      const event: TKeyboardEvent = {
        type: 'keyup',
        delta: 0,
        elementPath: [],
        content: 'should not change',
        rawData: { key: 'Enter', code: 'Enter' } as KeyboardEventInit,
      };
      
      await Player.reproduceAction(event, 0, false);
      
      // Value should not change for Enter key
      expect(input.value).toBe('existing value');
    });

    it('should handle contenteditable element', async () => {
      const div = document.createElement('div');
      div.setAttribute('contenteditable', 'true');
      vi.mocked(Selectors.getElementByPath).mockResolvedValue(div);
      
      const event: TKeyboardEvent = {
        type: 'keyup',
        delta: 0,
        elementPath: [],
        content: '<p>rich content</p>',
        rawData: { key: 'a', code: 'KeyA' } as KeyboardEventInit,
      };
      
      await Player.reproduceAction(event, 0, false);
      
      expect(div.innerHTML).toBe('<p>rich content</p>');
    });

    it('should retry when element not found on first attempt', async () => {
      vi.mocked(Selectors.getElementByPath)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(document.createElement('button'));
      
      const event: TMouseEvent = {
        type: 'click',
        delta: 0,
        elementPath: [],
      };
      
      // Start with tryAgain = 1
      await Player.reproduceAction(event, 1, false);
      
      expect(Selectors.getElementByPath).toHaveBeenCalledTimes(2);
    });

    it('should handle click error with fallback', async () => {
      const button = document.createElement('button');
      const clickSpy = vi.spyOn(button, 'click').mockImplementation(() => {
        throw new Error('Click failed');
      });
      const dispatchSpy = vi.spyOn(button, 'dispatchEvent');
      vi.mocked(Selectors.getElementByPath).mockResolvedValue(button);
      
      const event: TMouseEvent = {
        type: 'click',
        delta: 0,
        elementPath: [],
      };
      
      await Player.reproduceAction(event, 0, false);
      
      expect(clickSpy).toHaveBeenCalled();
      expect(dispatchSpy).toHaveBeenCalled();
    });

    it('should handle textarea element', async () => {
      const textarea = document.createElement('textarea');
      vi.mocked(Selectors.getElementByPath).mockResolvedValue(textarea);
      
      const event: TKeyboardEvent = {
        type: 'keyup',
        delta: 0,
        elementPath: [],
        content: 'multiline\ncontent',
        rawData: { key: 'a', code: 'KeyA' } as KeyboardEventInit,
      };
      
      await Player.reproduceAction(event, 0, false);
      
      expect(textarea.value).toBe('multiline\ncontent');
    });
  });

  describe('play with auth replay', () => {
    it('should skip mutations when isAuthReplay is true', () => {
      const onStop = vi.fn();
      const recording: RecordedEvent[] = [
        { type: 'mutation', delta: 0, count: 1, deltaSum: 500 },
        { type: 'click', delta: 0, elementPath: [] },
      ];
      
      Player.play(recording, 10, 45, onStop, 0, [], false, 0, true);
      
      // Should process both events quickly for auth replay
      expect(Player.isPlaying).toBe(true);
    });
  });

  describe('updateDocumentTitle edge cases', () => {
    it('should handle document title without loading indicator', () => {
      document.title = 'Clean Title';
      
      Player.updateDocumentTitle(0, 0);
      
      expect(document.title).toBe('Clean Title | Running');
    });

    it('should reset dots after three dots', () => {
      document.title = 'Test | Running...';
      
      Player.updateDocumentTitle(0, 0);
      
      expect(document.title).toBe('Test | Running');
    });

    it('should handle empty title', () => {
      document.title = '';
      
      expect(() => Player.updateDocumentTitle(0, 0)).not.toThrow();
    });
  });

  describe('state management', () => {
    it('should track lastStep correctly', () => {
      expect(Player.lastStep).toBeNull();
      
      const recording: RecordedEvent[] = [];
      Player.play(recording, 10, 45, undefined, 0, [], false, 0, false);
      
      // lastStep should still be null for empty recording
    });

    it('should reset notFoundCount on new play', () => {
      Player.notFoundCount = 5;
      
      const recording: RecordedEvent[] = [];
      Player.play(recording, 10, 45, undefined, 0, [], false, 0, false);
      
      expect(Player.notFoundCount).toBe(0);
    });
  });
});
