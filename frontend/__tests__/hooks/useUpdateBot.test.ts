import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useUpdateBot from '@/hooks/useUpdateBot';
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

describe('useUpdateBot', () => {
  const mockUpdateBotRow = vi.fn();

  const defaultContextValue = {
    updateBotRow: mockUpdateBotRow,
    addBotRow: vi.fn(),
    deleteBotRow: vi.fn(),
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
    const { result } = renderHook(() => useUpdateBot(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.updateBot).toBe('function');
    expect(typeof result.current.suspendBot).toBe('function');
    expect(typeof result.current.resumeBot).toBe('function');
  });

  it('should update bot and call updateBotRow on success', async () => {
    const mockUpdatedBot = {
      id: 'bot-123',
      name: 'Updated Name',
      description: 'Updated description',
    };

    server.use(
      http.patch('http://localhost:3001/api/v1/bots/bot-123', () => {
        return HttpResponse.json(mockUpdatedBot);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateBot(), { wrapper });

    await act(async () => {
      await result.current.updateBot('bot-123', 'Updated Name', 'Updated description');
    });

    expect(mockUpdateBotRow).toHaveBeenCalledWith(mockUpdatedBot);
  });

  it('should send correct payload when updating', async () => {
    let capturedPayload: any;

    server.use(
      http.patch('http://localhost:3001/api/v1/bots/:botId', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: 'bot-id', name: 'Test' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateBot(), { wrapper });

    await act(async () => {
      await result.current.updateBot('bot-123', 'New Name', 'New Description');
    });

    expect(capturedPayload.name).toBe('New Name');
    expect(capturedPayload.description).toBe('New Description');
  });

  it('should suspend bot and call updateBotRow on success', async () => {
    const mockSuspendedBot = {
      id: 'bot-123',
      name: 'Bot',
      status: 'suspended',
    };

    server.use(
      http.post('http://localhost:3001/api/v1/bots/bot-123/suspend', () => {
        return HttpResponse.json(mockSuspendedBot);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateBot(), { wrapper });

    await act(async () => {
      await result.current.suspendBot('bot-123');
    });

    expect(mockUpdateBotRow).toHaveBeenCalledWith(mockSuspendedBot);
  });

  it('should resume bot and call updateBotRow on success', async () => {
    const mockResumedBot = {
      id: 'bot-123',
      name: 'Bot',
      status: 'active',
    };

    server.use(
      http.post('http://localhost:3001/api/v1/bots/bot-123/resume', () => {
        return HttpResponse.json(mockResumedBot);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateBot(), { wrapper });

    await act(async () => {
      await result.current.resumeBot('bot-123');
    });

    expect(mockUpdateBotRow).toHaveBeenCalledWith(mockResumedBot);
  });

  it('should handle update API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.patch('http://localhost:3001/api/v1/bots/bot-123', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateBot(), { wrapper });

    await act(async () => {
      await result.current.updateBot('bot-123', 'Name', 'Desc');
    });

    expect(mockUpdateBotRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle suspend API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/bots/bot-123/suspend', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateBot(), { wrapper });

    await act(async () => {
      await result.current.suspendBot('bot-123');
    });

    expect(mockUpdateBotRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle resume API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/bots/bot-123/resume', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateBot(), { wrapper });

    await act(async () => {
      await result.current.resumeBot('bot-123');
    });

    expect(mockUpdateBotRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
