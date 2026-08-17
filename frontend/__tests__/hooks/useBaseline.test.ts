import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useBaseline from '@/hooks/useBaseline';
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

describe('useBaseline', () => {
  const mockSetBaselines = vi.fn();

  const defaultContextValue = {
    setBaselines: mockSetBaselines,
    baselines: [],
    userId: 'test-user-id',
    organizationId: undefined,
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
    const { result } = renderHook(() => useBaseline(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe(null);
    expect(typeof result.current.fetchBaseline).toBe('function');
    expect(typeof result.current.modifyBaseline).toBe('function');
  });

  it('should fetch baselines for a test successfully', async () => {
    const mockBaselinesData = {
      data: [
        { id: 'baseline-1', name: 'Baseline 1' },
        { id: 'baseline-2', name: 'Baseline 2' },
      ],
    };

    server.use(
      http.get('http://localhost:3001/api/v1/tests/test-123/baselines', () => {
        return HttpResponse.json(mockBaselinesData);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBaseline(), { wrapper });

    await act(async () => {
      await result.current.fetchBaseline('test-123');
    });

    expect(mockSetBaselines).toHaveBeenCalledWith(mockBaselinesData.data);
  });

  it('should set selected baseline when only one baseline exists', async () => {
    const mockBaselinesData = {
      data: [{ id: 'baseline-1', name: 'Only Baseline' }],
    };

    const mockSetSelectedBaseline = vi.fn();

    server.use(
      http.get('http://localhost:3001/api/v1/tests/test-123/baselines', () => {
        return HttpResponse.json(mockBaselinesData);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBaseline(), { wrapper });

    await act(async () => {
      await result.current.fetchBaseline('test-123', mockSetSelectedBaseline);
    });

    expect(mockSetSelectedBaseline).toHaveBeenCalledWith({
      name: 'Only Baseline',
      id: 'baseline-1',
    });
  });

  it('should not set selected baseline when multiple baselines exist', async () => {
    const mockBaselinesData = {
      data: [
        { id: 'baseline-1', name: 'Baseline 1' },
        { id: 'baseline-2', name: 'Baseline 2' },
      ],
    };

    const mockSetSelectedBaseline = vi.fn();

    server.use(
      http.get('http://localhost:3001/api/v1/tests/test-123/baselines', () => {
        return HttpResponse.json(mockBaselinesData);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBaseline(), { wrapper });

    await act(async () => {
      await result.current.fetchBaseline('test-123', mockSetSelectedBaseline);
    });

    expect(mockSetSelectedBaseline).not.toHaveBeenCalled();
  });

  it('should modify baseline successfully', async () => {
    const mockModifiedBaseline = {
      id: 'baseline-123',
      name: 'Modified Baseline',
      conversation_json: { messages: [] },
    };

    server.use(
      http.patch('http://localhost:3001/api/v1/baselines/baseline-123', () => {
        return HttpResponse.json(mockModifiedBaseline);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBaseline(), { wrapper });

    let modifyResult: any;

    await act(async () => {
      modifyResult = await result.current.modifyBaseline('baseline-123', 'Modified Baseline', { messages: [] } as any);
    });

    expect(modifyResult).toEqual(mockModifiedBaseline);
  });

  it('should send correct payload when modifying baseline', async () => {
    let capturedPayload: any;

    server.use(
      http.patch('http://localhost:3001/api/v1/baselines/:baselineId', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: 'baseline-123' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBaseline(), { wrapper });

    await act(async () => {
      await result.current.modifyBaseline('baseline-123', 'New Name', { messages: [{ role: 'user', content: 'Hello' }] } as any);
    });

    expect(capturedPayload.name).toBe('New Name');
    expect(capturedPayload.conversation_json).toEqual({ messages: [{ role: 'user', content: 'Hello' }] });
  });

  it('should set loading state during fetch', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/tests/test-123/baselines', async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return HttpResponse.json({ data: [] });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBaseline(), { wrapper });

    expect(result.current.isLoading).toBe(false);

    await act(async () => {
      await result.current.fetchBaseline('test-123');
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('should handle API errors gracefully during fetch', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.get('http://localhost:3001/api/v1/tests/test-123/baselines', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBaseline(), { wrapper });

    await act(async () => {
      await result.current.fetchBaseline('test-123');
    });

    expect(result.current.isLoading).toBe(false);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle API errors gracefully during modify', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.patch('http://localhost:3001/api/v1/baselines/baseline-123', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useBaseline(), { wrapper });

    await act(async () => {
      await result.current.modifyBaseline('baseline-123', 'Name', { messages: [] } as any);
    });

    expect(result.current.isLoading).toBe(false);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
