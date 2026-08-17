import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useAddBot from '@/hooks/useAddBot';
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

describe('useAddBot', () => {
  const mockAddBotRow = vi.fn();

  const defaultContextValue = {
    addBotRow: mockAddBotRow,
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
    deleteBotRow: vi.fn(),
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
    const { result } = renderHook(() => useAddBot(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.addBot).toBe('function');
  });

  it('should call API and add bot row on success', async () => {
    const mockBotResponse = {
      id: 'new-bot-id',
      name: 'New Bot',
      description: 'New bot description',
      interaction_type: 'chat',
    };

    server.use(
      http.post('http://localhost:3001/api/v1/bots', () => {
        return HttpResponse.json(mockBotResponse);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddBot(), { wrapper });

    await act(async () => {
      await result.current.addBot('New Bot', 'New bot description', 'chat', 'customer_service');
    });

    expect(mockAddBotRow).toHaveBeenCalledWith(mockBotResponse);
  });

  it('should send correct payload with empty description as null', async () => {
    let capturedPayload: any;

    server.use(
      http.post('http://localhost:3001/api/v1/bots', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: 'bot-id', name: 'Test' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddBot(), { wrapper });

    await act(async () => {
      await result.current.addBot('New Bot', '', 'voice', 'sales');
    });

    expect(capturedPayload.name).toBe('New Bot');
    expect(capturedPayload.description).toBe(null);
    expect(capturedPayload.interaction_type).toBe('voice');
    expect(capturedPayload.designation).toBe('sales');
    expect(capturedPayload.generate_placeholder_children).toBe(true);
    expect(capturedPayload.organization_id).toBe('system');
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/bots', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddBot(), { wrapper });

    await act(async () => {
      await result.current.addBot('New Bot', 'Description', 'chat', 'support');
    });

    expect(mockAddBotRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should include description when provided', async () => {
    let capturedPayload: any;

    server.use(
      http.post('http://localhost:3001/api/v1/bots', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: 'bot-id', name: 'Test' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddBot(), { wrapper });

    await act(async () => {
      await result.current.addBot('My Bot', 'My description', 'chat', 'general');
    });

    expect(capturedPayload.description).toBe('My description');
  });
});
