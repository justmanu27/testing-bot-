import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useDeleteBot from '@/hooks/useDeleteBot';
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

describe('useDeleteBot', () => {
  const mockDeleteBotRow = vi.fn();

  const defaultContextValue = {
    deleteBotRow: mockDeleteBotRow,
    addBotRow: vi.fn(),
    setBotLists: vi.fn(),
    setIsApiLoading: vi.fn(),
    selectedBot: null,
    userId: 'test-user-id',
    organizationId: undefined,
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
    selectedEnvironment: null,
    setSelectedBot: vi.fn(),
    setSelectedSuite: vi.fn(),
    setSelectedEnvironment: vi.fn(),
    updateBotRow: vi.fn(),
    setSuiteLists: vi.fn(),
    updateSuiteRow: vi.fn(),
    deleteSuiteRow: vi.fn(),
    addSuiteRow: vi.fn(),
    setEnvironmentLists: vi.fn(),
    updateEnvironmentRow: vi.fn(),
    addEnvironmentRow: vi.fn(),
    deleteEnvironmentRow: vi.fn(),
    copyBot: vi.fn(),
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
    const { result } = renderHook(() => useDeleteBot(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.deleteBot).toBe('function');
  });

  it('should call API and delete bot row on success', async () => {
    server.use(
      http.delete('http://localhost:3001/api/v1/bots/bot-123', () => {
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteBot(), { wrapper });

    await act(async () => {
      await result.current.deleteBot('bot-123');
    });

    expect(mockDeleteBotRow).toHaveBeenCalledWith('bot-123');
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/bots/bot-123', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteBot(), { wrapper });

    await act(async () => {
      await result.current.deleteBot('bot-123');
    });

    expect(mockDeleteBotRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should call API with correct bot ID', async () => {
    let capturedBotId: string | undefined;

    server.use(
      http.delete('http://localhost:3001/api/v1/bots/:botId', ({ params }) => {
        capturedBotId = params.botId as string;
        return HttpResponse.json({ success: true });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteBot(), { wrapper });

    await act(async () => {
      await result.current.deleteBot('specific-bot-id');
    });

    expect(capturedBotId).toBe('specific-bot-id');
  });

  it('should handle 404 errors', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.delete('http://localhost:3001/api/v1/bots/non-existent', () => {
        return new HttpResponse(null, { status: 404 });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDeleteBot(), { wrapper });

    await act(async () => {
      await result.current.deleteBot('non-existent');
    });

    expect(mockDeleteBotRow).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
