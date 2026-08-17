import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import useAddEnvironment from '@/hooks/useAddEnvironment';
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

describe('useAddEnvironment', () => {
  const mockAddEnvironmentRow = vi.fn();

  const defaultContextValue = {
    addEnvironmentRow: mockAddEnvironmentRow,
    setEnvironmentLists: vi.fn(),
    selectedEnvironment: null,
    userId: 'test-user-id',
    organizationId: undefined,
    updateEnvironmentRow: vi.fn(),
    deleteEnvironmentRow: vi.fn(),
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
    const { result } = renderHook(() => useAddEnvironment(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.addEnvironment).toBe('function');
  });

  it('should add environment and call addEnvironmentRow on success', async () => {
    const mockEnvironmentResponse = {
      id: 'new-env-id',
      name: 'New Environment',
      url: 'https://new.example.com',
      auth_url: 'https://auth.example.com',
      has_auth_replay: false,
    };

    server.use(
      http.post('http://localhost:3001/api/v1/environments', () => {
        return HttpResponse.json(mockEnvironmentResponse);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddEnvironment(), { wrapper });

    await act(async () => {
      await result.current.addEnvironment({
        bot_id: 'bot-1',
        name: 'New Environment',
        url: 'https://new.example.com',
      });
    });

    expect(mockAddEnvironmentRow).toHaveBeenCalledWith({
      id: 'new-env-id',
      name: 'New Environment',
      url: 'https://new.example.com',
      auth_url: 'https://auth.example.com',
      has_auth_replay: false,
    });
  });

  it('should send correct payload', async () => {
    let capturedPayload: any;

    server.use(
      http.post('http://localhost:3001/api/v1/environments', async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({
          id: 'env-id',
          name: 'Test',
          url: 'https://test.com',
          auth_url: null,
          has_auth_replay: false,
        });
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddEnvironment(), { wrapper });

    await act(async () => {
      await result.current.addEnvironment({
        bot_id: 'bot-123',
        name: 'Test Environment',
        url: 'https://test.example.com',
        auth_url: 'https://auth.test.com',
      });
    });

    expect(capturedPayload.bot_id).toBe('bot-123');
    expect(capturedPayload.name).toBe('Test Environment');
    expect(capturedPayload.url).toBe('https://test.example.com');
    expect(capturedPayload.auth_url).toBe('https://auth.test.com');
  });

  it('should handle API errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    server.use(
      http.post('http://localhost:3001/api/v1/environments', () => {
        return HttpResponse.error();
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddEnvironment(), { wrapper });

    await act(async () => {
      await result.current.addEnvironment({
        bot_id: 'bot-1',
        name: 'New Environment',
        url: 'https://new.example.com',
      });
    });

    expect(mockAddEnvironmentRow).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('should handle environment with auth replay', async () => {
    const mockEnvironmentResponse = {
      id: 'auth-env-id',
      name: 'Auth Environment',
      url: 'https://auth.example.com',
      auth_url: 'https://login.example.com',
      has_auth_replay: true,
    };

    server.use(
      http.post('http://localhost:3001/api/v1/environments', () => {
        return HttpResponse.json(mockEnvironmentResponse);
      })
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddEnvironment(), { wrapper });

    await act(async () => {
      await result.current.addEnvironment({
        bot_id: 'bot-1',
        name: 'Auth Environment',
        url: 'https://auth.example.com',
        auth_url: 'https://login.example.com',
      });
    });

    expect(mockAddEnvironmentRow).toHaveBeenCalledWith(
      expect.objectContaining({
        has_auth_replay: true,
      })
    );
  });
});
