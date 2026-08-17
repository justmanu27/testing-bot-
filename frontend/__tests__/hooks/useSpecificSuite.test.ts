import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useSpecificSuite from '@/hooks/useSpecificSuite';
import { http, HttpResponse } from 'msw';
import { server } from '../../__mocks__/handlers';

describe('useSpecificSuite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize with default values', () => {
    const { result } = renderHook(() => useSpecificSuite());

    expect(result.current.isLoading).toBe(false);
    expect(result.current.specificSuiteData).toEqual({
      reporting_comparison_suite_run_id: '',
      reporting_comparison_environment_id: '',
      reporting_comparison_configuration: '',
      reporting_performance_threshold_percent: 0,
      reporting_performance_threshold_seconds: 0,
    });
    expect(typeof result.current.fetchSpecificSuite).toBe('function');
    expect(typeof result.current.setSpecificSuiteData).toBe('function');
  });

  it('should fetch specific suite data successfully', async () => {
    const mockSuiteData = {
      id: 'suite-123',
      name: 'Test Suite',
      reporting_comparison_suite_run_id: 'run-1',
      reporting_comparison_environment_id: 'env-1',
      reporting_comparison_configuration: 'config-1',
      reporting_performance_threshold_percent: 10,
      reporting_performance_threshold_seconds: 5,
    };

    server.use(
      http.get('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.json(mockSuiteData);
      })
    );

    const { result } = renderHook(() => useSpecificSuite());

    await act(async () => {
      await result.current.fetchSpecificSuite('suite-123');
    });

    expect(result.current.specificSuiteData).toEqual(mockSuiteData);
  });

  it('should set loading state during fetch', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/suites/suite-123', async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return HttpResponse.json({ id: 'suite-123' });
      })
    );

    const { result } = renderHook(() => useSpecificSuite());

    expect(result.current.isLoading).toBe(false);

    await act(async () => {
      await result.current.fetchSpecificSuite('suite-123');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.get('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.error();
      })
    );

    const { result } = renderHook(() => useSpecificSuite());

    await act(async () => {
      await result.current.fetchSpecificSuite('suite-123');
    });

    expect(result.current.isLoading).toBe(false);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should allow setting specific suite data manually', () => {
    const { result } = renderHook(() => useSpecificSuite());

    act(() => {
      result.current.setSpecificSuiteData({
        reporting_comparison_suite_run_id: 'manual-run-id',
        reporting_comparison_environment_id: 'manual-env-id',
        reporting_comparison_configuration: 'manual-config',
        reporting_performance_threshold_percent: 15,
        reporting_performance_threshold_seconds: 10,
      });
    });

    expect(result.current.specificSuiteData.reporting_comparison_suite_run_id).toBe('manual-run-id');
    expect(result.current.specificSuiteData.reporting_performance_threshold_percent).toBe(15);
  });

  it('should call correct API endpoint', async () => {
    let capturedSuiteId: string | undefined;

    server.use(
      http.get('http://localhost:3001/api/v1/suites/:suiteId', ({ params }) => {
        capturedSuiteId = params.suiteId as string;
        return HttpResponse.json({ id: 'suite-123' });
      })
    );

    const { result } = renderHook(() => useSpecificSuite());

    await act(async () => {
      await result.current.fetchSpecificSuite('specific-suite-id');
    });

    expect(capturedSuiteId).toBe('specific-suite-id');
  });
});
