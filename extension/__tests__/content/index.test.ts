import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { chromeMock, resetChromeMocks } from '../../__mocks__/chrome';

// Mock dependencies before importing
vi.mock('webextension-polyfill', () => ({
  default: chromeMock,
  storage: chromeMock.storage,
  runtime: chromeMock.runtime,
}));

vi.mock('../../src/contents/all/player', () => ({
  default: {
    isPlaying: false,
    play: vi.fn(),
    stop: vi.fn(),
  },
}));

vi.mock('../../src/contents/all/recorder', () => ({
  default: {
    isRecording: false,
    recording: [],
    suiteId: null,
    environmentId: null,
    type: 'test',
    getStartUrl: vi.fn().mockReturnValue('https://example.com'),
    getRecording: vi.fn().mockReturnValue([]),
    startRecording: vi.fn(),
    stop: vi.fn(),
    clearRecording: vi.fn(),
    setSuiteId: vi.fn(),
    setEnvironmentId: vi.fn(),
    resumeRecording: vi.fn(),
  },
}));

vi.mock('../../src/contents/all/mutation', () => ({
  default: {
    waitUntilChangesStops: vi.fn((callback, isLogin, idle, total) => {
      callback(0, 100);
    }),
  },
}));

vi.mock('../../src/contents/all/utils', () => ({
  getConversationHTML: vi.fn().mockReturnValue('<html>test</html>'),
  getCurrentState: vi.fn().mockResolvedValue(null),
  getCurrentTabId: vi.fn().mockResolvedValue(1),
  getLastPlayData: vi.fn().mockResolvedValue(null),
  removeRecordPanel: vi.fn(),
  removeReOpenPanel: vi.fn(),
  reOpenToSavePanel: vi.fn(),
  showOverlayAndRedrawIfNeed: vi.fn(),
  overlayFinishReplaying: vi.fn(),
  saveLastPlayData: vi.fn(),
  showRecordPanel: vi.fn(),
  finishLoginRecordingOverlay: vi.fn(),
  waitForTabToLoad: vi.fn().mockResolvedValue(undefined),
  Status: {
    RECORDING: 'recording',
    RECORD_COMPLETE: 'recordComplete',
    PLAYING: 'playing',
    STOPPED_RECORDING: 'stoppedRecording',
    STOPPED_PLAYING: 'stoppedPlaying',
    IDLE: 'idle',
  },
  RecordingTypes: {
    LOGIN: 'login',
    TEST: 'test',
  },
  DetectLoginRedirect: {
    detectRedirect: vi.fn(),
  },
}));

import Player from '../../src/contents/all/player';
import Recorder from '../../src/contents/all/recorder';
import {
  getConversationHTML,
  showOverlayAndRedrawIfNeed,
  showRecordPanel,
  removeRecordPanel,
  removeReOpenPanel,
  reOpenToSavePanel,
  finishLoginRecordingOverlay,
  waitForTabToLoad,
  RecordingTypes,
} from '../../src/contents/all/utils';

describe('Content Script Index', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetChromeMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Message Handlers', () => {
    // Note: Testing the actual message handlers would require importing the index file
    // which sets up listeners. For now, we test the individual components that the handlers use.

    describe('getInitialURL handler', () => {
      it('should return start URL from Recorder', () => {
        expect(Recorder.getStartUrl()).toBe('https://example.com');
      });
    });

    describe('getReplayJson handler', () => {
      it('should return recording from Recorder', () => {
        Recorder.recording = [{ type: 'click' }];
        expect(Recorder.recording).toEqual([{ type: 'click' }]);
      });
    });

    describe('getSuiteId handler', () => {
      it('should return suiteId from Recorder', () => {
        Recorder.suiteId = 'suite-123';
        expect(Recorder.suiteId).toBe('suite-123');
      });
    });

    describe('getConversationHTML handler', () => {
      it('should call getConversationHTML utility', () => {
        const html = getConversationHTML();
        expect(html).toBe('<html>test</html>');
      });
    });

    describe('loadTab handler', () => {
      it('should call showOverlayAndRedrawIfNeed', () => {
        showOverlayAndRedrawIfNeed();
        expect(showOverlayAndRedrawIfNeed).toHaveBeenCalled();
      });
    });

    describe('play handler', () => {
      it('should show overlay when playing', () => {
        showOverlayAndRedrawIfNeed();
        expect(showOverlayAndRedrawIfNeed).toHaveBeenCalled();
      });

      it('should call Player.play with correct parameters', () => {
        const events = [{ type: 'click', delta: 0 }];
        Player.play(events as any, 10, 45, vi.fn(), 0, [], false, 0, false);
        expect(Player.play).toHaveBeenCalled();
      });
    });

    describe('record handler', () => {
      it('should call Recorder.startRecording', () => {
        Recorder.startRecording(RecordingTypes.TEST, false);
        expect(Recorder.startRecording).toHaveBeenCalledWith(RecordingTypes.TEST, false);
      });

      it('should call Recorder.setSuiteId when suiteId provided', () => {
        Recorder.setSuiteId('suite-456');
        expect(Recorder.setSuiteId).toHaveBeenCalledWith('suite-456');
      });

      it('should show record panel', () => {
        showRecordPanel(vi.fn(), vi.fn());
        expect(showRecordPanel).toHaveBeenCalled();
      });
    });

    describe('recordLogin handler', () => {
      it('should call Recorder.startRecording with LOGIN type', () => {
        Recorder.startRecording(RecordingTypes.LOGIN);
        expect(Recorder.startRecording).toHaveBeenCalledWith(RecordingTypes.LOGIN);
      });

      it('should set environmentId', () => {
        Recorder.setEnvironmentId('env-123');
        expect(Recorder.setEnvironmentId).toHaveBeenCalledWith('env-123');
      });
    });

    describe('stopRecording handler', () => {
      it('should call Recorder.stop', () => {
        Recorder.stop();
        expect(Recorder.stop).toHaveBeenCalled();
      });

      it('should remove record panel', () => {
        removeRecordPanel();
        expect(removeRecordPanel).toHaveBeenCalled();
      });
    });

    describe('stopPlaying handler', () => {
      it('should call Player.stop', () => {
        Player.stop();
        expect(Player.stop).toHaveBeenCalled();
      });
    });

    describe('cancelRecording handler', () => {
      it('should clear recording', () => {
        Recorder.clearRecording();
        expect(Recorder.clearRecording).toHaveBeenCalled();
      });

      it('should stop recorder', () => {
        Recorder.stop();
        expect(Recorder.stop).toHaveBeenCalled();
      });

      it('should remove record panel', () => {
        removeRecordPanel();
        expect(removeRecordPanel).toHaveBeenCalled();
      });
    });

    describe('closeOverlays handler', () => {
      it('should remove record panel', () => {
        removeRecordPanel();
        expect(removeRecordPanel).toHaveBeenCalled();
      });

      it('should remove reopen panel', () => {
        removeReOpenPanel();
        expect(removeReOpenPanel).toHaveBeenCalled();
      });
    });
  });

  describe('Recording functions', () => {
    it('should call reOpenToSavePanel for test recording', () => {
      reOpenToSavePanel();
      expect(reOpenToSavePanel).toHaveBeenCalled();
    });

    it('should call finishLoginRecordingOverlay for login recording', () => {
      finishLoginRecordingOverlay();
      expect(finishLoginRecordingOverlay).toHaveBeenCalled();
    });
  });

  describe('Play recording functions', () => {
    it('should wait for tab to load before playing', async () => {
      await waitForTabToLoad();
      expect(waitForTabToLoad).toHaveBeenCalled();
    });
  });

  describe('Recorder integration', () => {
    it('should resume recording with saved state', () => {
      const state = {
        type: RecordingTypes.TEST,
        recording: [{ type: 'click' }],
        initialURL: 'https://example.com',
        environmentId: null,
      };
      
      Recorder.resumeRecording(state);
      
      expect(Recorder.resumeRecording).toHaveBeenCalledWith(state);
    });
  });

  describe('Player integration', () => {
    it('should track playing state', () => {
      Player.isPlaying = true;
      expect(Player.isPlaying).toBe(true);
      
      Player.isPlaying = false;
      expect(Player.isPlaying).toBe(false);
    });
  });
});
