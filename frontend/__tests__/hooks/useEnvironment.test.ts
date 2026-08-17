import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useEnvironment from '@/hooks/useEnvironment';
import { GlobalStateContext } from '@/globalState';
import { http, HttpResponse } from 'msw';
import { server, mockEnvironments } from '../../__mocks__/handlers';

// Create a wrapper component that provides the GlobalStateContext
const createWrapper = (contextValue: any) => {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      GlobalStateContext.Provider,
      { value: contextValue },
      children
    );
};

describe('useEnvironment', () => {
  const mockSetEnvironmentLists = vi.fn();
  const mockSetSelectedEnvironment = vi.fn();
  const mockUpdateEnvironmentRow = vi.fn();

  const defaultContextValue = {
    setEnvironmentLists: mockSetEnvironmentLists,
    selectedEnvironment: null,
    userId: 'test-user-id',
    organizationId: undefined,
    updateEnvironmentRow: mockUpdateEnvironmentRow,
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
    localStorage.clear();
  });

  it('should initialize with default values', () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    expect(result.current.error).toBe(null);
    expect(result.current.isEnvironmentsLoading).toBe(false);
    expect(result.current.isAuthReplayLoading).toBe(false);
    expect(typeof result.current.fetchEnvironment).toBe('function');
    expect(typeof result.current.fetchSpecificEnvironment).toBe('function');
    expect(typeof result.current.fetchAuthReplay).toBe('function');
  });

  it('should fetch environments for a bot successfully', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchEnvironment('bot-1');
    });

    expect(mockSetEnvironmentLists).toHaveBeenCalled();
    expect(mockSetSelectedEnvironment).toHaveBeenCalled();
  });

  it('should not fetch environments when userId is not provided', async () => {
    const contextWithoutUser = {
      ...defaultContextValue,
      userId: undefined,
    };
    const wrapper = createWrapper(contextWithoutUser);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchEnvironment('bot-1');
    });

    expect(mockSetEnvironmentLists).not.toHaveBeenCalled();
    expect(mockSetSelectedEnvironment).not.toHaveBeenCalled();
  });

  it('should set loading state during fetch', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    expect(result.current.isEnvironmentsLoading).toBe(false);

    await act(async () => {
      await result.current.fetchEnvironment('bot-1');
    });

    expect(result.current.isEnvironmentsLoading).toBe(false);
  });

  it('should select environment based on setEnvironmentId parameter', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(
      () => useEnvironment(mockSetSelectedEnvironment, 'env-1'),
      { wrapper }
    );

    await act(async () => {
      await result.current.fetchEnvironment('bot-1');
    });

    expect(mockSetSelectedEnvironment).toHaveBeenCalled();
  });

  it('should use localStorage to restore selected environment', async () => {
    localStorage.setItem('selectedEnvironmentId', 'env-2');

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchEnvironment('bot-1');
    });

    expect(mockSetSelectedEnvironment).toHaveBeenCalled();
  });

  it('should format environment data correctly', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchEnvironment('bot-1');
    });

    const formattedData = mockSetEnvironmentLists.mock.calls[0][0];
    expect(formattedData).toBeInstanceOf(Array);
    expect(formattedData[0]).toHaveProperty('id');
    expect(formattedData[0]).toHaveProperty('name');
    expect(formattedData[0]).toHaveProperty('url');
    expect(formattedData[0]).toHaveProperty('status');
  });

  it('should fetch auth replay for an environment', async () => {
    const mockAuthReplay = { replay: 'data' };

    server.use(
      http.get('http://localhost:3001/api/v1/environments/env-1/auth_replay', () => {
        return HttpResponse.json(mockAuthReplay);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    let authReplayData: any;

    await act(async () => {
      authReplayData = await result.current.fetchAuthReplay('env-1');
    });

    expect(authReplayData).toEqual(mockAuthReplay);
  });

  it('should set auth replay loading state', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/environments/env-1/auth_replay', () => {
        return HttpResponse.json({ replay: 'data' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    expect(result.current.isAuthReplayLoading).toBe(false);

    await act(async () => {
      await result.current.fetchAuthReplay('env-1');
    });

    expect(result.current.isAuthReplayLoading).toBe(false);
  });

  it('should fetch specific environment and update row', async () => {
    const mockEnvironment = {
      id: 'env-1',
      name: 'Development',
      url: 'https://dev.example.com',
      status: 'active',
    };

    server.use(
      http.get('http://localhost:3001/api/v1/environments/env-1', () => {
        return HttpResponse.json(mockEnvironment);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    let envData: any;

    await act(async () => {
      envData = await result.current.fetchSpecificEnvironment('env-1');
    });

    expect(envData).toEqual(mockEnvironment);
    expect(mockUpdateEnvironmentRow).toHaveBeenCalledWith(mockEnvironment);
  });

  it('should handle errors during environment fetch', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/bots/bot-1/environments', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchEnvironment('bot-1');
    });

    expect(result.current.error).not.toBe(null);
    expect(result.current.isEnvironmentsLoading).toBe(false);
  });

  it('should match existing selectedEnvironment if found in fetched environments', async () => {
    const contextWithSelectedEnvironment = {
      ...defaultContextValue,
      selectedEnvironment: { id: 'env-1', name: 'Development' },
    };
    const wrapper = createWrapper(contextWithSelectedEnvironment);
    const { result } = renderHook(() => useEnvironment(mockSetSelectedEnvironment), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchEnvironment('bot-1');
    });

    expect(mockSetSelectedEnvironment).toHaveBeenCalled();
  });
});
