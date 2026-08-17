import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useDeleteEnvironment from '@/hooks/useDeleteEnvironment';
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

describe('useDeleteEnvironment', () => {
  const mockDeleteEnvironmentRow = vi.fn();

  const defaultContextValue = {
    deleteEnvironmentRow: mockDeleteEnvironmentRow,
    addEnvironmentRow: vi.fn(),
    setEnvironmentLists: vi.fn(),
    selectedEnvironment: null,
    userId: 'test-user-id',
    organizationId: undefined,
    updateEnvironmentRow: vi.fn(),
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
    testData: null,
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
    setSelectedBot: vi.fn(),
    setSelectedSuite: vi.fn(),
    setSelectedEnvironment: vi.fn(),
    setSuiteLists: vi.fn(),
    updateSuiteRow: vi.fn(),
    deleteSuiteRow: vi.fn(),
    addSuiteRow: vi.fn(),
    copySuite: vi.fn(),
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
    const { result } = renderHook(() => useDeleteEnvironment(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.deleteEnvironment).toBe('function');
  });

  it('should delete environment and call deleteEnvironmentRow on success', async () => {
    server.use(
      http.delete('http://localhost:3001/api/v1/environments/env-123', () => {
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteEnvironment(), { wrapper });

    await act(async () => {
      await result.current.deleteEnvironment('env-123');
    });

    expect(mockDeleteEnvironmentRow).toHaveBeenCalledWith('env-123');
  });

  it('should call API with correct environment ID', async () => {
    let capturedEnvId: string | undefined;

    server.use(
      http.delete('http://localhost:3001/api/v1/environments/:envId', ({ params }) => {
        capturedEnvId = params.envId as string;
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteEnvironment(), { wrapper });

    await act(async () => {
      await result.current.deleteEnvironment('specific-env-id');
    });

    expect(capturedEnvId).toBe('specific-env-id');
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/environments/env-123', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteEnvironment(), { wrapper });

    await act(async () => {
      await result.current.deleteEnvironment('env-123');
    });

    expect(mockDeleteEnvironmentRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle 404 errors', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/environments/non-existent', () => {
        return new HttpResponse(null, { status: 404 });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteEnvironment(), { wrapper });

    await act(async () => {
      await result.current.deleteEnvironment('non-existent');
    });

    expect(mockDeleteEnvironmentRow).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
