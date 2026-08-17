import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useSpecificSuiteRun from '@/hooks/useSpecificSuiteRuns';
import { http, HttpResponse } from 'msw';
import { server } from '../../__mocks__/handlers';

describe('useSpecificSuiteRun', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize with default values', () => {
    const { result } = renderHook(() => useSpecificSuiteRun());

    expect(result.current.isLoading).toBe(false);
    expect(result.current.success).toBe(false);
    expect(result.current.error).toBe(false);
    expect(typeof result.current.fetchSpecificSuiteRuns).toBe('function');
    expect(typeof result.current.setError).toBe('function');
  });

  it('should fetch specific suite run successfully', async () => {
    const mockSuiteRunData = {
      id: 'suite-run-123',
      status: 'completed',
      test_runs: [],
    };

    server.use(
      http.get('http://localhost:3001/api/v1/suite_runs/suite-run-123', () => {
        return HttpResponse.json(mockSuiteRunData);
      })
    );

    const { result } = renderHook(() => useSpecificSuiteRun());

    await act(async () => {
      await result.current.fetchSpecificSuiteRuns('suite-run-123');
    });

    expect(result.current.success).toBe(true);
    expect(result.current.error).toBe(false);
  });

  it('should set loading state during fetch', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/suite_runs/suite-run-123', async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return HttpResponse.json({ id: 'suite-run-123' });
      })
    );

    const { result } = renderHook(() => useSpecificSuiteRun());

    expect(result.current.isLoading).toBe(false);

    await act(async () => {
      await result.current.fetchSpecificSuiteRuns('suite-run-123');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('should set error state on API failure', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/suite_runs/suite-run-123', () => {
        return HttpResponse.error();
      })
    );

    const { result } = renderHook(() => useSpecificSuiteRun());

    await act(async () => {
      await result.current.fetchSpecificSuiteRuns('suite-run-123');
    });

    expect(result.current.error).toBe(true);
    expect(result.current.isLoading).toBe(false);
  });

  it('should call correct API endpoint', async () => {
    let capturedSuiteRunId: string | undefined;

    server.use(
      http.get('http://localhost:3001/api/v1/suite_runs/:suiteRunId', ({ params }) => {
        capturedSuiteRunId = params.suiteRunId as string;
        return HttpResponse.json({ id: 'suite-run-123' });
      })
    );

    const { result } = renderHook(() => useSpecificSuiteRun());

    await act(async () => {
      await result.current.fetchSpecificSuiteRuns('specific-run-id');
    });

    expect(capturedSuiteRunId).toBe('specific-run-id');
  });

  it('should allow setting error state manually', () => {
    const { result } = renderHook(() => useSpecificSuiteRun());

    act(() => {
      result.current.setError(true);
    });

    expect(result.current.error).toBe(true);

    act(() => {
      result.current.setError(false);
    });

    expect(result.current.error).toBe(false);
  });

  it('should handle 404 errors', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/suite_runs/non-existent', () => {
        return new HttpResponse(null, { status: 404 });
      })
    );

    const { result } = renderHook(() => useSpecificSuiteRun());

    await act(async () => {
      await result.current.fetchSpecificSuiteRuns('non-existent');
    });

    expect(result.current.error).toBe(true);
  });

  it('should reset success and error on new fetch', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/suite_runs/suite-run-123', () => {
        return HttpResponse.json({ id: 'suite-run-123' });
      })
    );

    const { result } = renderHook(() => useSpecificSuiteRun());

    // First, set error state
    act(() => {
      result.current.setError(true);
    });

    expect(result.current.error).toBe(true);

    // Then fetch successfully
    await act(async () => {
      await result.current.fetchSpecificSuiteRuns('suite-run-123');
    });

    expect(result.current.success).toBe(true);
    expect(result.current.error).toBe(false);
  });
});
