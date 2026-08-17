import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useDuplicateBot from '@/hooks/useDuplicateBot';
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

describe('useDuplicateBot', () => {
  const mockCopyBot = vi.fn();

  const defaultContextValue = {
    copyBot: mockCopyBot,
    addBotRow: vi.fn(),
    deleteBotRow: vi.fn(),
    updateBotRow: vi.fn(),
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
    setTestData: vi.fn(),
    deleteTestRuns: vi.fn(),
    updateTestdata: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize with default values', () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateBot(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.duplicateBot).toBe('function');
  });

  it('should duplicate bot and call copyBot on success', async () => {
    const mockDuplicatedBot = {
      id: 'duplicated-bot-id',
      name: 'Bot (Copy)',
      description: 'Duplicated bot',
    };

    server.use(
      http.post('http://localhost:3001/api/v1/bots/bot-123/copy', () => {
        return HttpResponse.json(mockDuplicatedBot);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateBot(), { wrapper });

    await act(async () => {
      await result.current.duplicateBot('bot-123');
    });

    expect(mockCopyBot).toHaveBeenCalledWith(mockDuplicatedBot);
  });

  it('should set loading state during duplication', async () => {
    server.use(
      http.post('http://localhost:3001/api/v1/bots/bot-123/copy', async () => {
        // Simulate delay
        await new Promise((resolve) => setTimeout(resolve, 10));
        return HttpResponse.json({ id: 'new-bot' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateBot(), { wrapper });

    expect(result.current.isLoading).toBe(false);

    await act(async () => {
      await result.current.duplicateBot('bot-123');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/bots/bot-123/copy', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateBot(), { wrapper });

    await act(async () => {
      await result.current.duplicateBot('bot-123');
    });

    expect(mockCopyBot).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should reset loading state after error', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/bots/bot-123/copy', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateBot(), { wrapper });

    await act(async () => {
      await result.current.duplicateBot('bot-123');
    });

    expect(result.current.isLoading).toBe(false);
    consoleSpy.mockRestore();
  });

  it('should call correct API endpoint with bot ID', async () => {
    let capturedBotId: string | undefined;

    server.use(
      http.post('http://localhost:3001/api/v1/bots/:botId/copy', ({ params }) => {
        capturedBotId = params.botId as string;
        return HttpResponse.json({ id: 'new-bot' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateBot(), { wrapper });

    await act(async () => {
      await result.current.duplicateBot('specific-bot-id');
    });

    expect(capturedBotId).toBe('specific-bot-id');
  });
});
