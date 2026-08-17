import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useDuplicateSuite from '@/hooks/useDuplicateSuite';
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

describe('useDuplicateSuite', () => {
  const mockCopySuite = vi.fn();
  const mockSetIsApiLoading = vi.fn();
  const mockSetLoaderMessage = vi.fn();

  const defaultContextValue = {
    copySuite: mockCopySuite,
    setIsApiLoading: mockSetIsApiLoading,
    setLoaderMessage: mockSetLoaderMessage,
    updateSuiteRow: vi.fn(),
    deleteSuiteRow: vi.fn(),
    addSuiteRow: vi.fn(),
    suiteLists: [],
    selectedEnvironment: { id: 'env-1' },
    userId: 'test-user-id',
    organizationId: undefined,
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
    const { result } = renderHook(() => useDuplicateSuite(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.duplicateSuite).toBe('function');
  });

  it('should duplicate suite and call copySuite on success', async () => {
    const mockDuplicatedSuite = {
      id: 'duplicated-suite-id',
      name: 'Suite (Copy)',
      description: 'Copied suite',
    };

    server.use(
      http.post('http://localhost:3001/api/v1/suites/suite-123/copy', () => {
        return HttpResponse.json(mockDuplicatedSuite);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateSuite(), { wrapper });

    await act(async () => {
      await result.current.duplicateSuite('suite-123');
    });

    expect(mockCopySuite).toHaveBeenCalledWith(mockDuplicatedSuite);
  });

  it('should set loader message during duplication', async () => {
    server.use(
      http.post('http://localhost:3001/api/v1/suites/suite-123/copy', () => {
        return HttpResponse.json({ id: 'new-suite' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateSuite(), { wrapper });

    await act(async () => {
      await result.current.duplicateSuite('suite-123');
    });

    expect(mockSetLoaderMessage).toHaveBeenCalledWith('Duplicating Suite...');
    expect(mockSetLoaderMessage).toHaveBeenLastCalledWith(null);
  });

  it('should set and reset API loading state', async () => {
    server.use(
      http.post('http://localhost:3001/api/v1/suites/suite-123/copy', () => {
        return HttpResponse.json({ id: 'new-suite' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateSuite(), { wrapper });

    await act(async () => {
      await result.current.duplicateSuite('suite-123');
    });

    expect(mockSetIsApiLoading).toHaveBeenCalledWith(true);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
  });

  it('should send custom name and description in payload', async () => {
    let capturedPayload: any;

    server.use(
      http.post('http://localhost:3001/api/v1/suites/:suiteId/copy', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: 'new-suite' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateSuite(), { wrapper });

    await act(async () => {
      await result.current.duplicateSuite('suite-123', 'Custom Name', 'Custom Description');
    });

    expect(capturedPayload.name).toBe('Custom Name');
    expect(capturedPayload.description).toBe('Custom Description');
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/suites/suite-123/copy', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateSuite(), { wrapper });

    await act(async () => {
      await result.current.duplicateSuite('suite-123');
    });

    expect(mockCopySuite).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
    expect(mockSetLoaderMessage).toHaveBeenLastCalledWith(null);
    consoleSpy.mockRestore();
  });

  it('should call correct API endpoint with suite ID', async () => {
    let capturedSuiteId: string | undefined;

    server.use(
      http.post('http://localhost:3001/api/v1/suites/:suiteId/copy', ({ params }) => {
        capturedSuiteId = params.suiteId as string;
        return HttpResponse.json({ id: 'new-suite' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useDuplicateSuite(), { wrapper });

    await act(async () => {
      await result.current.duplicateSuite('specific-suite-id');
    });

    expect(capturedSuiteId).toBe('specific-suite-id');
  });
});
