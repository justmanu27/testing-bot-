import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import React from "react";
import useTests from "@/hooks/useTests";
import { GlobalStateContext } from "@/globalState";
import { http, HttpResponse } from "msw";
import { server } from "../../__mocks__/handlers";

// Create a wrapper component that provides the GlobalStateContext
const createWrapper = (contextValue: any) => {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(GlobalStateContext.Provider, { value: contextValue }, children);
};

describe("useTests", () => {
  const mockSetTestData = vi.fn();

  const defaultContextValue = {
    setTestData: mockSetTestData,
    testData: null,
    userId: "test-user-id",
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
    defaultGeneratingMessage: "",
    setDefaultGeneratingMessage: vi.fn(),
    defaultGeneratingDescription: "",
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
    deleteTestRuns: vi.fn(),
    updateTestdata: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should initialize with default values", () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    expect(result.current.error).toBe(null);
    expect(result.current.isTestsLoading).toBe(false);
    expect(result.current.isTestLoading).toBe(false);
    expect(typeof result.current.fetchTests).toBe("function");
    expect(typeof result.current.fetchTest).toBe("function");
  });

  it("should fetch tests for a suite successfully", async () => {
    const mockTestsData = {
      data: [
        {
          id: "test-1",
          name: "Test 1",
          status: "Pass",
          recent_test_runs: [{ id: "run-1", status: "Pass", created_at: "2024-01-01T00:00:00Z" }],
        },
        {
          id: "test-2",
          name: "Test 2",
          status: "Fail",
          recent_test_runs: [],
        },
      ],
    };

    server.use(
      http.get("http://localhost:3001/api/v1/suites/suite-1/tests", () => {
        return HttpResponse.json(mockTestsData);
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    await act(async () => {
      await result.current.fetchTests("suite-1", null);
    });

    expect(mockSetTestData).toHaveBeenCalled();
  });

  it("should fetch tests with environment filter", async () => {
    let capturedUrl: string | undefined;

    server.use(
      http.get("http://localhost:3001/api/v1/suites/suite-1/tests", ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json({ data: [] });
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    await act(async () => {
      await result.current.fetchTests("suite-1", "env-123");
    });

    expect(capturedUrl).toContain("environment_id=env-123");
  });

  it("should set loading state during tests fetch", async () => {
    server.use(
      http.get("http://localhost:3001/api/v1/suites/suite-1/tests", async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return HttpResponse.json({ data: [] });
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    expect(result.current.isTestsLoading).toBe(false);

    await act(async () => {
      await result.current.fetchTests("suite-1", null, true);
    });

    expect(result.current.isTestsLoading).toBe(false);
  });

  it("should fetch a single test", async () => {
    const mockTestData = {
      id: "test-123",
      name: "Specific Test",
      description: "Test description",
    };

    server.use(
      http.get("http://localhost:3001/api/v1/tests/test-123", () => {
        return HttpResponse.json(mockTestData);
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    let testData: any;

    await act(async () => {
      testData = await result.current.fetchTest("test-123");
    });

    expect(testData).toEqual(mockTestData);
  });

  it("should set isTestLoading during single test fetch", async () => {
    server.use(
      http.get("http://localhost:3001/api/v1/tests/test-123", async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return HttpResponse.json({ id: "test-123" });
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    expect(result.current.isTestLoading).toBe(false);

    await act(async () => {
      await result.current.fetchTest("test-123");
    });

    expect(result.current.isTestLoading).toBe(false);
  });

  it("should call onComplete callback after fetching tests", async () => {
    server.use(
      http.get("http://localhost:3001/api/v1/suites/suite-1/tests", () => {
        return HttpResponse.json({ data: [] });
      }),
    );

    const mockOnComplete = vi.fn();

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    await act(async () => {
      await result.current.fetchTests("suite-1", null, true, mockOnComplete);
    });

    expect(mockOnComplete).toHaveBeenCalled();
  });

  it("should sort test runs by created_at", async () => {
    const mockTestsData = {
      data: [
        {
          id: "test-1",
          name: "Test 1",
          recent_test_runs: [
            { id: "run-2", status: "Fail", created_at: "2024-01-02T00:00:00Z" },
            { id: "run-1", status: "Pass", created_at: "2024-01-01T00:00:00Z" },
          ],
        },
      ],
    };

    server.use(
      http.get("http://localhost:3001/api/v1/suites/suite-1/tests", () => {
        return HttpResponse.json(mockTestsData);
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    await act(async () => {
      await result.current.fetchTests("suite-1", null);
    });

    const calledData = mockSetTestData.mock.calls[0][0];
    expect(calledData[0].test_runs[0].id).toBe("run-1");
    expect(calledData[0].test_runs[1].id).toBe("run-2");
  });

  it("should handle API errors gracefully", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    server.use(
      http.get("http://localhost:3001/api/v1/suites/suite-1/tests", () => {
        return HttpResponse.error();
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useTests(), { wrapper });

    await act(async () => {
      await result.current.fetchTests("suite-1", null);
    });

    expect(mockSetTestData).toHaveBeenCalledWith([]);
    expect(result.current.isTestsLoading).toBe(false);
    consoleSpy.mockRestore();
  });
});
