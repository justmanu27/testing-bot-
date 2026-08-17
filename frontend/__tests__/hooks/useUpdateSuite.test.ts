import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useUpdateSuite from '@/hooks/useUpdateSuite';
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

describe('useUpdateSuite', () => {
  const mockUpdateSuiteRow = vi.fn();
  const mockSetIsApiLoading = vi.fn();
  const mockSetLoaderMessage = vi.fn();

  const defaultContextValue = {
    updateSuiteRow: mockUpdateSuiteRow,
    setIsApiLoading: mockSetIsApiLoading,
    setLoaderMessage: mockSetLoaderMessage,
    deleteSuiteRow: vi.fn(),
    addSuiteRow: vi.fn(),
    suiteLists: [],
    selectedEnvironment: { id: 'env-1' },
    userId: 'test-user-id',
    organizationId: undefined,
    copySuite: vi.fn(),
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
    const { result } = renderHook(() => useUpdateSuite(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.updateSuite).toBe('function');
  });

  it('should update suite and call updateSuiteRow on success', async () => {
    const mockUpdatedSuite = {
      id: 'suite-123',
      name: 'Updated Suite',
      description: 'Updated description',
      default_success_criteria: 'Pass all',
      default_variant_count: 5,
      default_iteration_count: 10,
      default_variant_language_settings: [],
      default_baselines_enabled: true,
      status: 'active',
      status_info: null,
      idle_timeout_seconds: 30,
      total_timeout_seconds: 300,
    };

    server.use(
      http.patch('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.json(mockUpdatedSuite);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateSuite(), { wrapper });

    await act(async () => {
      await result.current.updateSuite('suite-123', { name: 'Updated Suite' }, false);
    });

    expect(mockUpdateSuiteRow).toHaveBeenCalled();
  });

  it('should set loader message when editing variants', async () => {
    const mockUpdatedSuite = {
      id: 'suite-123',
      name: 'Suite',
      description: '',
      default_success_criteria: '',
      default_variant_count: 5,
      default_iteration_count: 10,
      default_variant_language_settings: [],
      default_baselines_enabled: true,
      status: 'active',
      status_info: null,
      idle_timeout_seconds: 30,
      total_timeout_seconds: 300,
    };

    server.use(
      http.patch('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.json(mockUpdatedSuite);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateSuite(), { wrapper });

    await act(async () => {
      await result.current.updateSuite('suite-123', { default_variant_count: 5 }, true);
    });

    expect(mockSetLoaderMessage).toHaveBeenCalledWith('Generating Variants...');
    expect(mockSetLoaderMessage).toHaveBeenLastCalledWith(null);
  });

  it('should not set loader message when not editing variants', async () => {
    server.use(
      http.patch('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.json({
          id: 'suite-123',
          name: 'Suite',
          description: '',
          default_success_criteria: '',
          default_variant_count: 3,
          default_iteration_count: 5,
          default_variant_language_settings: [],
          default_baselines_enabled: true,
          status: 'active',
          status_info: null,
          idle_timeout_seconds: 30,
          total_timeout_seconds: 300,
        });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateSuite(), { wrapper });

    await act(async () => {
      await result.current.updateSuite('suite-123', { name: 'New Name' }, false);
    });

    expect(mockSetLoaderMessage).toHaveBeenCalledWith(null);
  });

  it('should set and reset API loading state', async () => {
    server.use(
      http.patch('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.json({
          id: 'suite-123',
          name: 'Suite',
          description: '',
          default_success_criteria: '',
          default_variant_count: 3,
          default_iteration_count: 5,
          default_variant_language_settings: [],
          default_baselines_enabled: true,
          status: 'active',
          status_info: null,
          idle_timeout_seconds: 30,
          total_timeout_seconds: 300,
        });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateSuite(), { wrapper });

    await act(async () => {
      await result.current.updateSuite('suite-123', { name: 'Test' }, false);
    });

    expect(mockSetIsApiLoading).toHaveBeenCalledWith(true);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.patch('http://localhost:3001/api/v1/suites/suite-123', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateSuite(), { wrapper });

    await act(async () => {
      await result.current.updateSuite('suite-123', { name: 'Test' }, false);
    });

    expect(mockUpdateSuiteRow).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
    consoleSpy.mockRestore();
  });

  it('should send correct payload to API', async () => {
    let capturedPayload: any;

    server.use(
      http.patch('http://localhost:3001/api/v1/suites/:suiteId', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({
          id: 'suite-123',
          name: 'Suite',
          description: '',
          default_success_criteria: '',
          default_variant_count: 3,
          default_iteration_count: 5,
          default_variant_language_settings: [],
          default_baselines_enabled: true,
          status: 'active',
          status_info: null,
          idle_timeout_seconds: 30,
          total_timeout_seconds: 300,
        });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateSuite(), { wrapper });

    await act(async () => {
      await result.current.updateSuite('suite-123', {
        name: 'New Name',
        description: 'New Description',
        default_variant_count: 10,
      }, false);
    });

    expect(capturedPayload.name).toBe('New Name');
    expect(capturedPayload.description).toBe('New Description');
    expect(capturedPayload.default_variant_count).toBe(10);
  });
});
