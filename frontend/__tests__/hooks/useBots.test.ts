import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import React from 'react';
import useBots from '@/hooks/useBots';
import { GlobalStateContext } from '@/globalState';
import { mockBots } from '../../__mocks__/handlers';

// Create a wrapper component that provides the GlobalStateContext
const createWrapper = (contextValue: any) => {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      GlobalStateContext.Provider,
      { value: contextValue },
      children
    );
};

describe('useBots', () => {
  const mockSetBotLists = vi.fn();
  const mockSetIsApiLoading = vi.fn();
  const mockSetSelectedBot = vi.fn();

  const defaultContextValue = {
    setBotLists: mockSetBotLists,
    setIsApiLoading: mockSetIsApiLoading,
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
    addBotRow: vi.fn(),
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
    localStorage.clear();
  });

  it('should initialize with default values', () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBots(mockSetSelectedBot), {
      wrapper,
    });

    expect(result.current.error).toBe(null);
    expect(result.current.isBotsLoading).toBe(false);
    expect(typeof result.current.fetchBots).toBe('function');
  });

  it('should fetch bots for a user successfully', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBots(mockSetSelectedBot), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchBots();
    });

    expect(mockSetIsApiLoading).toHaveBeenCalledWith(true);
    expect(mockSetBotLists).toHaveBeenCalled();
    expect(mockSetSelectedBot).toHaveBeenCalled();
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
  });

  it('should fetch bots for an organization when organizationId is provided', async () => {
    const contextWithOrg = {
      ...defaultContextValue,
      organizationId: 'test-org-id',
    };
    const wrapper = createWrapper(contextWithOrg);
    const { result } = renderHook(() => useBots(mockSetSelectedBot), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchBots();
    });

    expect(mockSetBotLists).toHaveBeenCalled();
    expect(mockSetSelectedBot).toHaveBeenCalled();
  });

  it('should not fetch bots when userId is not provided', async () => {
    const contextWithoutUser = {
      ...defaultContextValue,
      userId: undefined,
    };
    const wrapper = createWrapper(contextWithoutUser);
    const { result } = renderHook(() => useBots(mockSetSelectedBot), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchBots();
    });

    expect(mockSetBotLists).not.toHaveBeenCalled();
    expect(mockSetSelectedBot).not.toHaveBeenCalled();
  });

  it('should set loading state during fetch', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBots(mockSetSelectedBot), {
      wrapper,
    });

    expect(result.current.isBotsLoading).toBe(false);

    const fetchPromise = act(async () => {
      await result.current.fetchBots();
    });

    await fetchPromise;

    expect(result.current.isBotsLoading).toBe(false);
  });

  it('should select bot based on setBotId parameter', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(
      () => useBots(mockSetSelectedBot, 'bot-1'),
      { wrapper }
    );

    await act(async () => {
      await result.current.fetchBots();
    });

    expect(mockSetSelectedBot).toHaveBeenCalled();
    // The first call should be with a bot matching bot-1 or the first bot
    const setSelectedBotCall = mockSetSelectedBot.mock.calls[0][0];
    expect(setSelectedBotCall).toBeDefined();
  });

  it('should use localStorage to restore selected bot', async () => {
    localStorage.setItem('selectedBotId', 'bot-2');

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBots(mockSetSelectedBot), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchBots();
    });

    expect(mockSetSelectedBot).toHaveBeenCalled();
  });

  it('should format bot data correctly', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBots(mockSetSelectedBot), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchBots();
    });

    const formattedData = mockSetBotLists.mock.calls[0][0];
    expect(formattedData).toBeInstanceOf(Array);
    expect(formattedData[0]).toHaveProperty('id');
    expect(formattedData[0]).toHaveProperty('name');
    expect(formattedData[0]).toHaveProperty('description');
    expect(formattedData[0]).toHaveProperty('interaction_type');
  });

  it('should not overwrite selectedBot if already set', async () => {
    const contextWithSelectedBot = {
      ...defaultContextValue,
      selectedBot: { id: 'existing-bot', name: 'Existing Bot' },
    };
    const wrapper = createWrapper(contextWithSelectedBot);
    const { result } = renderHook(() => useBots(mockSetSelectedBot), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchBots();
    });

    // setSelectedBot should not be called when selectedBot is already set
    expect(mockSetSelectedBot).not.toHaveBeenCalled();
  });
});
