import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useUpdateEnvironment from '@/hooks/useUpdateEnvironment';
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

describe('useUpdateEnvironment', () => {
  const mockUpdateEnvironmentRow = vi.fn();
  const mockSetSelectedEnvironment = vi.fn();

  const defaultContextValue = {
    updateEnvironmentRow: mockUpdateEnvironmentRow,
    selectedEnvironment: null,
    setSelectedEnvironment: mockSetSelectedEnvironment,
    deleteEnvironmentRow: vi.fn(),
    addEnvironmentRow: vi.fn(),
    setEnvironmentLists: vi.fn(),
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
    setSuiteLists: vi.fn(),
    updateSuiteRow: vi.fn(),
    deleteSuiteRow: vi.fn(),
    addSuiteRow: vi.fn(),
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
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.updateEnvironment).toBe('function');
    expect(typeof result.current.updateAuthUrl).toBe('function');
    expect(typeof result.current.suspendEnvironment).toBe('function');
    expect(typeof result.current.resumeEnvironment).toBe('function');
  });

  it('should update environment and call updateEnvironmentRow on success', async () => {
    const mockUpdatedEnv = {
      id: 'env-123',
      name: 'Updated Name',
      url: 'https://updated.example.com',
    };

    server.use(
      http.patch('http://localhost:3001/api/v1/environments/env-123', () => {
        return HttpResponse.json(mockUpdatedEnv);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    await act(async () => {
      await result.current.updateEnvironment('env-123', 'Updated Name', 'https://updated.example.com');
    });

    expect(mockUpdateEnvironmentRow).toHaveBeenCalledWith(mockUpdatedEnv);
  });

  it('should update selectedEnvironment if it matches the updated environment', async () => {
    const mockUpdatedEnv = {
      id: 'env-123',
      name: 'Updated Name',
      url: 'https://updated.example.com',
    };

    server.use(
      http.patch('http://localhost:3001/api/v1/environments/env-123', () => {
        return HttpResponse.json(mockUpdatedEnv);
      })
    );

    const contextWithSelectedEnv = {
      ...defaultContextValue,
      selectedEnvironment: { id: 'env-123', name: 'Old Name' },
    };

    const wrapper = createWrapper(contextWithSelectedEnv);
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    await act(async () => {
      await result.current.updateEnvironment('env-123', 'Updated Name', 'https://updated.example.com');
    });

    expect(mockSetSelectedEnvironment).toHaveBeenCalledWith(mockUpdatedEnv);
  });

  it('should not update selectedEnvironment if it does not match', async () => {
    const mockUpdatedEnv = {
      id: 'env-456',
      name: 'Updated Name',
    };

    server.use(
      http.patch('http://localhost:3001/api/v1/environments/env-456', () => {
        return HttpResponse.json(mockUpdatedEnv);
      })
    );

    const contextWithDifferentSelectedEnv = {
      ...defaultContextValue,
      selectedEnvironment: { id: 'env-123', name: 'Different Env' },
    };

    const wrapper = createWrapper(contextWithDifferentSelectedEnv);
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    await act(async () => {
      await result.current.updateEnvironment('env-456', 'Updated Name');
    });

    expect(mockSetSelectedEnvironment).not.toHaveBeenCalled();
  });

  it('should update auth URL', async () => {
    let capturedPayload: any;
    const mockUpdatedEnv = {
      id: 'env-123',
      auth_url: 'https://new-auth.example.com',
    };

    server.use(
      http.patch('http://localhost:3001/api/v1/environments/env-123', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json(mockUpdatedEnv);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    await act(async () => {
      await result.current.updateAuthUrl('env-123', 'https://new-auth.example.com', []);
    });

    expect(capturedPayload.auth_url).toBe('https://new-auth.example.com');
    expect(mockUpdateEnvironmentRow).toHaveBeenCalled();
  });

  it('should suspend environment', async () => {
    const mockSuspendedEnv = {
      id: 'env-123',
      status: 'suspended',
    };

    server.use(
      http.post('http://localhost:3001/api/v1/environments/env-123/suspend', () => {
        return HttpResponse.json(mockSuspendedEnv);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    await act(async () => {
      await result.current.suspendEnvironment('env-123');
    });

    expect(mockUpdateEnvironmentRow).toHaveBeenCalledWith(mockSuspendedEnv);
  });

  it('should resume environment', async () => {
    const mockResumedEnv = {
      id: 'env-123',
      status: 'active',
    };

    server.use(
      http.post('http://localhost:3001/api/v1/environments/env-123/resume', () => {
        return HttpResponse.json(mockResumedEnv);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    await act(async () => {
      await result.current.resumeEnvironment('env-123');
    });

    expect(mockUpdateEnvironmentRow).toHaveBeenCalledWith(mockResumedEnv);
  });

  it('should handle API errors gracefully during update', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.patch('http://localhost:3001/api/v1/environments/env-123', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    await act(async () => {
      await result.current.updateEnvironment('env-123', 'Name');
    });

    expect(mockUpdateEnvironmentRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should include phone_number in update payload when provided', async () => {
    let capturedPayload: any;

    server.use(
      http.patch('http://localhost:3001/api/v1/environments/:envId', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: 'env-id' });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateEnvironment(), { wrapper });

    await act(async () => {
      await result.current.updateEnvironment('env-123', 'Name', 'https://url.com', '+1234567890');
    });

    expect(capturedPayload.phone_number).toBe('+1234567890');
  });
});
