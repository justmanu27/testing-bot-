import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useSuites from '@/hooks/useSuites';
import { GlobalStateContext } from '@/globalState';
import { mockSuites } from '../../__mocks__/handlers';

// Create a wrapper component that provides the GlobalStateContext
const createWrapper = (contextValue: any) => {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      GlobalStateContext.Provider,
      { value: contextValue },
      children
    );
};

describe('useSuites', () => {
  const mockSetSuiteLists = vi.fn();
  const mockSetSelectedSuite = vi.fn();
  const mockUpdateSuiteRow = vi.fn();

  const defaultContextValue = {
    setSuiteLists: mockSetSuiteLists,
    selectedSuite: null,
    userId: 'test-user-id',
    organizationId: undefined,
    updateSuiteRow: mockUpdateSuiteRow,
    botLists: [],
    setBotLists: vi.fn(),
    suiteLists: [],
    environmentLists: [],
    baselines: [],
    testData: null,
    isApiLoading: false,
    setIsApiLoading: vi.fn(),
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
    selectedBot: null,
    selectedEnvironment: null,
    setSelectedBot: vi.fn(),
    setSelectedSuite: vi.fn(),
    setSelectedEnvironment: vi.fn(),
    addBotRow: vi.fn(),
    updateBotRow: vi.fn(),
    deleteBotRow: vi.fn(),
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
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    expect(result.current.error).toBe(null);
    expect(result.current.isSuitesLoading).toBe(false);
    expect(result.current.isSuiteBaselinesLoading).toBe(false);
    expect(typeof result.current.fetchSuites).toBe('function');
    expect(typeof result.current.fetchSuite).toBe('function');
    expect(typeof result.current.fetchAllSuites).toBe('function');
    expect(typeof result.current.fetchSuiteVariantCsv).toBe('function');
    expect(typeof result.current.fetchAllSuiteBaselines).toBe('function');
  });

  it('should fetch suites for a bot successfully', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchSuites('bot-1');
    });

    expect(mockSetSuiteLists).toHaveBeenCalled();
    expect(mockSetSelectedSuite).toHaveBeenCalled();
  });

  it('should not fetch suites when userId is not provided', async () => {
    const contextWithoutUser = {
      ...defaultContextValue,
      userId: undefined,
    };
    const wrapper = createWrapper(contextWithoutUser);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchSuites('bot-1');
    });

    expect(mockSetSuiteLists).not.toHaveBeenCalled();
    expect(mockSetSelectedSuite).not.toHaveBeenCalled();
  });

  it('should set loading state during fetch', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    expect(result.current.isSuitesLoading).toBe(false);

    await act(async () => {
      await result.current.fetchSuites('bot-1');
    });

    expect(result.current.isSuitesLoading).toBe(false);
  });

  it('should select suite based on setSuiteId parameter', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(
      () => useSuites(mockSetSelectedSuite, 'suite-1'),
      { wrapper }
    );

    await act(async () => {
      await result.current.fetchSuites('bot-1');
    });

    expect(mockSetSelectedSuite).toHaveBeenCalled();
  });

  it('should use localStorage to restore selected suite', async () => {
    localStorage.setItem('selectedSuiteId', 'suite-2');

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchSuites('bot-1');
    });

    expect(mockSetSelectedSuite).toHaveBeenCalled();
  });

  it('should format suite data correctly', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchSuites('bot-1');
    });

    const formattedData = mockSetSuiteLists.mock.calls[0][0];
    expect(formattedData).toBeInstanceOf(Array);
    expect(formattedData[0]).toHaveProperty('id');
    expect(formattedData[0]).toHaveProperty('name');
    expect(formattedData[0]).toHaveProperty('description');
    expect(formattedData[0]).toHaveProperty('status');
    expect(formattedData[0]).toHaveProperty('default_success_criteria');
    expect(formattedData[0]).toHaveProperty('default_variant_count');
    expect(formattedData[0]).toHaveProperty('default_iteration_count');
  });

  it('should fetch a specific suite', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    let suiteData: any;

    await act(async () => {
      suiteData = await result.current.fetchSuite('suite-1');
    });

    expect(suiteData).toBeDefined();
    expect(mockUpdateSuiteRow).toHaveBeenCalled();
  });

  it('should fetch all suites', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    let allSuitesData: any;

    await act(async () => {
      allSuitesData = await result.current.fetchAllSuites();
    });

    expect(allSuitesData).toBeDefined();
  });

  it('should fetch suite variant CSV', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    let csvData: any;

    await act(async () => {
      csvData = await result.current.fetchSuiteVariantCsv('suite-1');
    });

    expect(csvData).toBeDefined();
  });

  it('should fetch all suite baselines', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    let baselinesData: any;

    await act(async () => {
      baselinesData = await result.current.fetchAllSuiteBaselines('suite-1');
    });

    expect(baselinesData).toBeDefined();
    expect(baselinesData.data).toBeInstanceOf(Array);
  });

  it('should set isSuiteBaselinesLoading during baselines fetch', async () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    expect(result.current.isSuiteBaselinesLoading).toBe(false);

    await act(async () => {
      await result.current.fetchAllSuiteBaselines('suite-1');
    });

    expect(result.current.isSuiteBaselinesLoading).toBe(false);
  });

  it('should match existing selectedSuite if found in fetched suites', async () => {
    const contextWithSelectedSuite = {
      ...defaultContextValue,
      selectedSuite: { id: 'suite-1', name: 'Existing Suite' },
    };
    const wrapper = createWrapper(contextWithSelectedSuite);
    const { result } = renderHook(() => useSuites(mockSetSelectedSuite), {
      wrapper,
    });

    await act(async () => {
      await result.current.fetchSuites('bot-1');
    });

    expect(mockSetSelectedSuite).toHaveBeenCalled();
    // Should have set the suite with matching id
    const setSelectedSuiteCall = mockSetSelectedSuite.mock.calls[0][0];
    expect(setSelectedSuiteCall.id).toBe('suite-1');
  });
});
