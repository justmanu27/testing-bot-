import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useDeleteTest from '@/hooks/useDeleteTest';
import { GlobalStateContext } from '@/globalState';
import { http, HttpResponse } from 'msw';
import { server } from '../../__mocks__/handlers';

// Create a wrapper component that provides the GlobalStateContext
const createWrapper = (contextValue: any) => {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      GlobalStateContext.Provider,
      { value: contextValue },
      children
    );
};

describe('useDeleteTest', () => {
  const mockDeleteTestRuns = vi.fn();

  const defaultContextValue = {
    deleteTestRuns: mockDeleteTestRuns,
    setTestData: vi.fn(),
    testData: null,
    userId: 'test-user-id',
    organizationId: undefined,
    addBotRow: vi.fn(),
    copyBot: vi.fn(),
    deleteBotRow: vi.fn(),
    updateBotRow: vi.fn(),
    setBotLists: vi.fn(),
    setIsApiLoading: vi.fn(),
    selectedBot: null,
    botLists: [],
    suiteLists: [],
    environmentLists: [],
    baselines: [],
    isApiLoading: false,
    organizationMemberships: [],
    loaderMessage: null,
    setLoaderMessage: vi.fn(),
    suiteRunSchedule: null,
    setSuiteRunSchedule: vi.fn(),
    selectedTestId: null,
    setSelectedTestId: vi.fn(),
    selectedTestName: null,
    setSelectedTestName: vi.fn(),
    selectedVariantId: null,
    setSelectedVariantId: vi.fn(),
    selectedBaselineId: null,
    setSelectedBaselineId: vi.fn(),
    selectedSuiteRunId: null,
    setSelectedSuiteRunId: vi.fn(),
    selectedTestRunId: null,
    setSelectedTestRunId: vi.fn(),
    selectedVariantRunId: null,
    setSelectedVariantRunId: vi.fn(),
    selectedEvaluationId: null,
    setSelectedEvaluationId: vi.fn(),
    defaultGeneratingMessage: '',
    setDefaultGeneratingMessage: vi.fn(),
    defaultGeneratingDescription: '',
    setDefaultGeneratingDescription: vi.fn(),
    selectedSuite: null,
    selectedEnvironment: null,
    setSelectedBot: vi.fn(),
    setSelectedSuite: vi.fn(),
    setSelectedEnvironment: vi.fn(),
    setSuiteLists: vi.fn(),
    updateSuiteRow: vi.fn(),
    deleteSuiteRow: vi.fn(),
    addSuiteRow: vi.fn(),
    setEnvironmentLists: vi.fn(),
    updateEnvironmentRow: vi.fn(),
    addEnvironmentRow: vi.fn(),
    deleteEnvironmentRow: vi.fn(),
    copySuite: vi.fn(),
    setBaselines: vi.fn(),
    deleteBaselineData: vi.fn(),
    addNewBaseline: vi.fn(),
    updateTestdata: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize with default values', () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteTest(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.deleteTest).toBe('function');
  });

  it('should delete test and call deleteTestRuns on success', async () => {
    const mockTestData = [
      { id: 'test-1', name: 'Test 1' },
      { id: 'test-2', name: 'Test 2' },
    ];

    server.use(
      http.delete('http://localhost:3001/api/v1/tests/test-123', () => {
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteTest(), { wrapper });

    await act(async () => {
      await result.current.deleteTest('test-123', mockTestData as any);
    });

    expect(mockDeleteTestRuns).toHaveBeenCalledWith('test-123', mockTestData);
  });

  it('should call API with correct test ID', async () => {
    let capturedTestId: string | undefined;

    server.use(
      http.delete('http://localhost:3001/api/v1/tests/:testId', ({ params }) => {
        capturedTestId = params.testId as string;
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteTest(), { wrapper });

    await act(async () => {
      await result.current.deleteTest('specific-test-id', null);
    });

    expect(capturedTestId).toBe('specific-test-id');
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/tests/test-123', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteTest(), { wrapper });

    await act(async () => {
      await result.current.deleteTest('test-123', null);
    });

    expect(mockDeleteTestRuns).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle null testData', async () => {
    server.use(
      http.delete('http://localhost:3001/api/v1/tests/test-123', () => {
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteTest(), { wrapper });

    await act(async () => {
      await result.current.deleteTest('test-123', null);
    });

    expect(mockDeleteTestRuns).toHaveBeenCalledWith('test-123', null);
  });

  it('should handle 404 errors', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/tests/non-existent', () => {
        return new HttpResponse(null, { status: 404 });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteTest(), { wrapper });

    await act(async () => {
      await result.current.deleteTest('non-existent', null);
    });

    expect(mockDeleteTestRuns).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
