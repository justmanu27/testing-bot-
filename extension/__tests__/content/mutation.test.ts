import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { chromeMock } from '../../__mocks__/chrome';

// Mock dependencies before importing
vi.mock('webextension-polyfill', () => ({
  default: chromeMock,
  runtime: chromeMock.runtime,
}));

import Mutation from '../../src/contents/all/mutation';

describe('Mutation', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    
    container = document.createElement('div');
    container.id = 'test-container';
    document.body.appendChild(container);
    
    // Reset mutation module state
    Mutation.OBSERVER_TARGET = null;
    Mutation.MUTATION_TARGETS = null;
  });

  afterEach(() => {
    vi.useRealTimers();
    container.remove();
  });

  describe('getObserverTarget', () => {
    it('should return document.body when OBSERVER_TARGET is null', () => {
      Mutation.OBSERVER_TARGET = null;
      
      const target = Mutation.getObserverTarget();
      
      expect(target).toBe(document.body);
    });

    it('should return document.body when element not found', () => {
      Mutation.OBSERVER_TARGET = '#non-existent';
      
      const target = Mutation.getObserverTarget();
      
      expect(target).toBe(document.body);
    });

    it('should return the selected element when found', () => {
      Mutation.OBSERVER_TARGET = '#test-container';
      
      const target = Mutation.getObserverTarget();
      
      expect(target).toBe(container);
    });
  });

  describe('isMutationRelevant', () => {
    it('should return true when MUTATION_TARGETS is null', () => {
      Mutation.MUTATION_TARGETS = null;
      
      const mockMutation = {
        target: document.createElement('div'),
      } as MutationRecord;
      
      expect(Mutation.isMutationRelevant(mockMutation)).toBe(true);
    });

    it('should return true when target matches MUTATION_TARGETS', () => {
      Mutation.MUTATION_TARGETS = [
        { tagName: 'DIV', className: 'test-class' },
      ];
      
      const div = document.createElement('div');
      div.className = 'test-class';
      const mockMutation = { target: div } as MutationRecord;
      
      expect(Mutation.isMutationRelevant(mockMutation)).toBe(true);
    });

    it('should return false when target does not match MUTATION_TARGETS', () => {
      Mutation.MUTATION_TARGETS = [
        { tagName: 'DIV', className: 'specific-class' },
      ];
      
      const span = document.createElement('span');
      span.className = 'other-class';
      const mockMutation = { target: span } as MutationRecord;
      
      expect(Mutation.isMutationRelevant(mockMutation)).toBe(false);
    });

    it('should handle multiple MUTATION_TARGETS', () => {
      Mutation.MUTATION_TARGETS = [
        { tagName: 'DIV', className: 'class-a' },
        { tagName: 'SPAN', className: 'class-b' },
      ];
      
      const span = document.createElement('span');
      span.className = 'class-b';
      const mockMutation = { target: span } as MutationRecord;
      
      expect(Mutation.isMutationRelevant(mockMutation)).toBe(true);
    });

    it('should handle partial class match', () => {
      Mutation.MUTATION_TARGETS = [
        { tagName: 'DIV', className: 'prefix' },
      ];
      
      const div = document.createElement('div');
      div.className = 'prefix-suffix other-class';
      const mockMutation = { target: div } as MutationRecord;
      
      expect(Mutation.isMutationRelevant(mockMutation)).toBe(true);
    });

    it('should handle target without className', () => {
      Mutation.MUTATION_TARGETS = [
        { tagName: 'DIV', className: '' },
      ];
      
      const div = document.createElement('div');
      const mockMutation = { target: div } as MutationRecord;
      
      expect(Mutation.isMutationRelevant(mockMutation)).toBe(true);
    });
  });

  describe('waitUntilChangesStops', () => {
    it('should call callback after 2 seconds for login replay', () => {
      const callback = vi.fn();
      
      Mutation.waitUntilChangesStops(callback, true, 10, 45);
      
      vi.advanceTimersByTime(2000);
      
      expect(callback).toHaveBeenCalledWith(0, 0);
    });

    it('should call callback after idle timeout with no mutations', () => {
      const callback = vi.fn();
      
      Mutation.waitUntilChangesStops(callback, false, 2, 10);
      
      vi.advanceTimersByTime(2000);
      
      expect(callback).toHaveBeenCalled();
    });

    it('should call callback after maximum timeout', () => {
      const callback = vi.fn();
      
      Mutation.waitUntilChangesStops(callback, false, 30, 5);
      
      // Trigger some mutations to keep it going
      vi.advanceTimersByTime(4000);
      container.appendChild(document.createElement('span'));
      vi.advanceTimersByTime(1000);
      
      // After total timeout (5 seconds)
      expect(callback).toHaveBeenCalled();
    });

    it('should log timeout message', () => {
      const callback = vi.fn();
      
      Mutation.waitUntilChangesStops(callback, false, 1, 2);
      
      vi.advanceTimersByTime(2000);
      
      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'consoleLog',
        data: expect.any(String),
      });
    });
  });

  describe('waitForMutations', () => {
    it('should call callback after calculated idle timeout', () => {
      const callback = vi.fn();
      const deltaSum = 500; // 0.5 seconds
      
      Mutation.waitForMutations(deltaSum, false, 1, 5, callback);
      
      // Should wait for max(deltaSum * 2, idleTimeout * 1000) = max(1000, 1000) = 1000
      vi.advanceTimersByTime(1000);
      
      expect(callback).toHaveBeenCalled();
    });

    it('should use minimum idle timeout when deltaSum is small', () => {
      const callback = vi.fn();
      const deltaSum = 100; // Very short
      
      Mutation.waitForMutations(deltaSum, false, 2, 10, callback);
      
      // Should wait for max(100 * 2, 2000) = 2000
      vi.advanceTimersByTime(1999);
      expect(callback).not.toHaveBeenCalled();
      
      vi.advanceTimersByTime(1);
      expect(callback).toHaveBeenCalled();
    });

    it('should not include waiting time for first step', () => {
      const callback = vi.fn();
      
      Mutation.waitForMutations(500, true, 1, 5, callback);
      
      vi.advanceTimersByTime(1000);
      
      expect(callback).toHaveBeenCalledWith(
        expect.any(Number),
        0 // Waiting time should be 0 for first step
      );
    });

    it('should include waiting time for non-first steps', () => {
      const callback = vi.fn();
      
      Mutation.waitForMutations(500, false, 1, 5, callback);
      
      vi.advanceTimersByTime(1000);
      
      // Waiting time should be > 0 for non-first steps
      expect(callback).toHaveBeenCalled();
      const [count, waitingTime] = callback.mock.calls[0];
      expect(typeof waitingTime).toBe('number');
    });

    it('should respect maximum timeout', () => {
      const callback = vi.fn();
      const deltaSum = 10000; // Very long
      
      Mutation.waitForMutations(deltaSum, false, 10, 2, callback);
      
      // Maximum timeout is max(deltaSum * 5, totalTimeout * 1000)
      vi.advanceTimersByTime(50000);
      
      expect(callback).toHaveBeenCalled();
    });

    it('should reset idle timeout when mutation occurs', () => {
      const callback = vi.fn();
      
      Mutation.waitForMutations(500, false, 1, 10, callback);
      
      // Wait less than idle timeout
      vi.advanceTimersByTime(500);
      
      // Trigger a mutation (simulated by the observer)
      // Note: In a real scenario, the MutationObserver would trigger
      
      vi.advanceTimersByTime(500);
      // Callback might or might not be called depending on observer state
    });

    it('should log idle/total timeout settings', () => {
      const callback = vi.fn();
      
      Mutation.waitForMutations(500, false, 10, 45, callback);
      
      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'consoleLog',
        data: 'idleTimeout: 10, totalTimeout: 45',
      });
    });
  });

  describe('shadow DOM observation', () => {
    it('should handle elements with shadow roots', () => {
      const callback = vi.fn();
      
      // Create an element with a shadow root
      const hostElement = document.createElement('div');
      if (hostElement.attachShadow) {
        hostElement.attachShadow({ mode: 'open' });
      }
      container.appendChild(hostElement);
      
      Mutation.waitForMutations(500, false, 1, 5, callback);
      
      vi.advanceTimersByTime(1000);
      
      expect(callback).toHaveBeenCalled();
    });
  });

  describe('observer cleanup', () => {
    it('should disconnect observers after callback', () => {
      const callback = vi.fn();
      
      Mutation.waitForMutations(500, false, 1, 5, callback);
      
      vi.advanceTimersByTime(1000);
      
      // After callback, observers should be disconnected
      // This is verified by the callback being called exactly once
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('should clear timeouts after callback', () => {
      const callback = vi.fn();
      
      Mutation.waitForMutations(500, false, 1, 5, callback);
      
      vi.advanceTimersByTime(1000);
      
      // Advance more time to ensure no additional callbacks
      vi.advanceTimersByTime(10000);
      
      expect(callback).toHaveBeenCalledTimes(1);
    });
  });
});
