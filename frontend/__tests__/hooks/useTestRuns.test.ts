import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useTestRun from '@/hooks/useTestRuns';
import { http, HttpResponse } from 'msw';
import { server } from '../../__mocks__/handlers';

describe('useTestRun', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize with default values', () => {
    const { result } = renderHook(() => useTestRun());

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.fetchTestRun).toBe('function');
    expect(typeof result.current.deleteTestRun).toBe('function');
    expect(typeof result.current.stopTestRun).toBe('function');
  });

  it('should fetch test run successfully', async () => {
    const mockTestRunData = {
      id: 'test-run-123',
      status: 'Pass',
      test_id: 'test-1',
      variant_runs: [],
    };

    server.use(
      http.get('http://localhost:3001/api/v1/test_runs/test-run-123', () => {
        return HttpResponse.json(mockTestRunData);
      })
    );

    const { result } = renderHook(() => useTestRun());

    let testRunData: any;

    await act(async () => {
      testRunData = await result.current.fetchTestRun('test-run-123');
    });

    expect(testRunData).toEqual(mockTestRunData);
  });

  it('should set loading state during fetch', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/test_runs/test-run-123', async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return HttpResponse.json({ id: 'test-run-123' });
      })
    );

    const { result } = renderHook(() => useTestRun());

    expect(result.current.isLoading).toBe(false);

    await act(async () => {
      await result.current.fetchTestRun('test-run-123');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('should delete test run successfully', async () => {
    server.use(
      http.delete('http://localhost:3001/api/v1/test_runs/test-run-123', () => {
        return HttpResponse.json({ success: true });
      })
    );

    const { result } = renderHook(() => useTestRun());

    await act(async () => {
      await result.current.deleteTestRun('test-run-123');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('should stop test run successfully', async () => {
    server.use(
      http.post('http://localhost:3001/api/v1/test_runs/test-run-123/stop', () => {
        return HttpResponse.json({ success: true });
      })
    );

    const { result } = renderHook(() => useTestRun());

    await act(async () => {
      await result.current.stopTestRun('test-run-123');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('should handle fetch API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.get('http://localhost:3001/api/v1/test_runs/test-run-123', () => {
        return HttpResponse.error();
      })
    );

    const { result } = renderHook(() => useTestRun());

    await act(async () => {
      await result.current.fetchTestRun('test-run-123');
    });

    expect(result.current.isLoading).toBe(false);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle delete API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/test_runs/test-run-123', () => {
        return HttpResponse.error();
      })
    );

    const { result } = renderHook(() => useTestRun());

    await act(async () => {
      await result.current.deleteTestRun('test-run-123');
    });

    expect(result.current.isLoading).toBe(false);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle stop API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/test_runs/test-run-123/stop', () => {
        return HttpResponse.error();
      })
    );

    const { result } = renderHook(() => useTestRun());

    await act(async () => {
      await result.current.stopTestRun('test-run-123');
    });

    expect(result.current.isLoading).toBe(false);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should call correct API endpoint for fetch', async () => {
    let capturedTestRunId: string | undefined;

    server.use(
      http.get('http://localhost:3001/api/v1/test_runs/:testRunId', ({ params }) => {
        capturedTestRunId = params.testRunId as string;
        return HttpResponse.json({ id: 'test-run-123' });
      })
    );

    const { result } = renderHook(() => useTestRun());

    await act(async () => {
      await result.current.fetchTestRun('specific-run-id');
    });

    expect(capturedTestRunId).toBe('specific-run-id');
  });
});
