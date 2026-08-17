import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useTransferBot from '@/hooks/useTransferBot';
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

describe('useTransferBot', () => {
  const mockAddBotRow = vi.fn();

  const defaultContextValue = {
    addBotRow: mockAddBotRow,
    copyBot: vi.fn(),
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
    const { result } = renderHook(() => useTransferBot(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.transferBot).toBe('function');
  });

  it('should transfer bot and call addBotRow on success', async () => {
    const mockTransferredBot = {
      id: 'transferred-bot-id',
      name: 'Transferred Bot',
      description: 'Transferred bot description',
    };

    const mockBotLists = [
      { id: 'bot-1', name: 'Bot 1' },
      { id: 'bot-2', name: 'Bot 2' },
    ];

    server.use(
      http.post('http://localhost:3001/api/v1/bots/transfer', () => {
        return HttpResponse.json(mockTransferredBot);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTransferBot(), { wrapper });

    await act(async () => {
      await result.current.transferBot('bot-123', mockBotLists as any);
    });

    expect(mockAddBotRow).toHaveBeenCalledWith(mockTransferredBot, mockBotLists);
  });

  it('should send correct payload', async () => {
    let capturedPayload: any;

    server.use(
      http.post('http://localhost:3001/api/v1/bots/transfer', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: 'bot-id' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTransferBot(), { wrapper });

    await act(async () => {
      await result.current.transferBot('bot-to-transfer', []);
    });

    expect(capturedPayload.id).toBe('bot-to-transfer');
    expect(capturedPayload.organization_id).toBe('system');
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/bots/transfer', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTransferBot(), { wrapper });

    await act(async () => {
      await result.current.transferBot('bot-123', []);
    });

    expect(mockAddBotRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should pass botLists to addBotRow', async () => {
    const mockBotLists = [
      { id: 'existing-bot-1', name: 'Existing Bot 1' },
      { id: 'existing-bot-2', name: 'Existing Bot 2' },
    ];

    server.use(
      http.post('http://localhost:3001/api/v1/bots/transfer', () => {
        return HttpResponse.json({ id: 'new-bot', name: 'New Bot' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTransferBot(), { wrapper });

    await act(async () => {
      await result.current.transferBot('bot-to-transfer', mockBotLists as any);
    });

    expect(mockAddBotRow).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'new-bot' }),
      mockBotLists
    );
  });

  it('should handle 403 forbidden error', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/bots/transfer', () => {
        return new HttpResponse(null, { status: 403 });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTransferBot(), { wrapper });

    await act(async () => {
      await result.current.transferBot('bot-123', []);
    });

    expect(mockAddBotRow).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
