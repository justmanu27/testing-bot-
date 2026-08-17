import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useDeleteSuite from '@/hooks/useDeleteSuite';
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

describe('useDeleteSuite', () => {
  const mockDeleteSuiteRow = vi.fn();

  const defaultContextValue = {
    deleteSuiteRow: mockDeleteSuiteRow,
    addSuiteRow: vi.fn(),
    setLoaderMessage: vi.fn(),
    setIsApiLoading: vi.fn(),
    suiteLists: [],
    selectedEnvironment: { id: 'env-1' },
    userId: 'test-user-id',
    organizationId: undefined,
    updateSuiteRow: vi.fn(),
    copySuite: vi.fn(),
    setSuiteLists: vi.fn(),
    addBotRow: vi.fn(),
    copyBot: vi.fn(),
    deleteBotRow: vi.fn(),
    updateBotRow: vi.fn(),
    setBotLists: vi.fn(),
    selectedBot: null,
    botLists: [],
    environmentLists: [],
    baselines: [],
    testData: null,
    isApiLoading: false,
    organizationMemberships: [],
    loaderMessage: null,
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
    setSelectedBot: vi.fn(),
    setSelectedSuite: vi.fn(),
    setEnvironmentLists: vi.fn(),
    updateEnvironmentRow: vi.fn(),
    addEnvironmentRow: vi.fn(),
    deleteEnvironmentRow: vi.fn(),
    setBaselines: vi.fn(),
    deleteBaselineData: vi.fn(),
    addNewBaseline: vi.fn(),
    setTestData: vi.fn(),
    deleteTestRuns: vi.fn(),
    updateTestdata: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize with default values', () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteSuite(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.deleteSuite).toBe('function');
  });

  it('should delete suite and call deleteSuiteRow on success', async () => {
    server.use(
      http.delete('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteSuite(), { wrapper });

    await act(async () => {
      await result.current.deleteSuite('suite-123');
    });

    expect(mockDeleteSuiteRow).toHaveBeenCalledWith('suite-123');
  });

  it('should set loading state during deletion', async () => {
    server.use(
      http.delete('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteSuite(), { wrapper });

    expect(result.current.isLoading).toBe(false);

    await act(async () => {
      await result.current.deleteSuite('suite-123');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('should call API with correct suite ID', async () => {
    let capturedSuiteId: string | undefined;

    server.use(
      http.delete('http://localhost:3001/api/v1/suites/:suiteId', ({ params }) => {
        capturedSuiteId = params.suiteId as string;
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteSuite(), { wrapper });

    await act(async () => {
      await result.current.deleteSuite('specific-suite-id');
    });

    expect(capturedSuiteId).toBe('specific-suite-id');
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteSuite(), { wrapper });

    await act(async () => {
      await result.current.deleteSuite('suite-123');
    });

    expect(mockDeleteSuiteRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    consoleSpy.mockRestore();
  });

  it('should handle 404 errors', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/suites/non-existent', () => {
        return new HttpResponse(null, { status: 404 });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteSuite(), { wrapper });

    await act(async () => {
      await result.current.deleteSuite('non-existent');
    });

    expect(mockDeleteSuiteRow).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
