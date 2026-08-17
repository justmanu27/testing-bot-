import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import React from "react";
import useUpdateTest from "@/hooks/useUpdateTest";
import { GlobalStateContext } from "@/globalState";
import { http, HttpResponse } from "msw";
import { server } from "../../__mocks__/handlers";

// Create a wrapper component that provides the GlobalStateContext
const createWrapper = (contextValue: any) => {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(GlobalStateContext.Provider, { value: contextValue }, children);
};

describe("useUpdateTest", () => {
  const mockUpdateTestdata = vi.fn();
  const mockSetIsApiLoading = vi.fn();
  const mockSetTestData = vi.fn();

  const defaultContextValue = {
    updateTestdata: mockUpdateTestdata,
    setIsApiLoading: mockSetIsApiLoading,
    testData: [
      { id: "test-1", name: "Test 1", use_default_variant_count: true },
      { id: "test-2", name: "Test 2", use_default_variant_count: true },
    ],
    setTestData: mockSetTestData,
    deleteTestRuns: vi.fn(),
    userId: "test-user-id",
    organizationId: undefined,
    addBotRow: vi.fn(),
    copyBot: vi.fn(),
    deleteBotRow: vi.fn(),
    updateBotRow: vi.fn(),
    setBotLists: vi.fn(),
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
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should initialize with default values", () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateTest(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.updateTest).toBe("function");
    expect(typeof result.current.updateTestVariantCount).toBe("function");
  });

  it("should update test and call updateTestdata on success", async () => {
    const mockUpdatedTest = {
      id: "test-123",
      name: "Updated Test",
      description: "Updated description",
    };

    const mockTestData = [{ id: "test-123", name: "Original Test" }];

    server.use(
      http.patch("http://localhost:3001/api/v1/tests/test-123", () => {
        return HttpResponse.json(mockUpdatedTest);
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateTest(), { wrapper });

    await act(async () => {
      await result.current.updateTest("test-123", { name: "Updated Test" } as any, mockTestData as any);
    });

    expect(mockUpdateTestdata).toHaveBeenCalledWith(mockUpdatedTest, mockTestData);
  });

  it("should remove id from editTestData before sending", async () => {
    let capturedPayload: any;

    server.use(
      http.patch("http://localhost:3001/api/v1/tests/:testId", async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: "test-123" });
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateTest(), { wrapper });

    await act(async () => {
      await result.current.updateTest("test-123", { id: "test-123", name: "Updated" } as any, null);
    });

    expect(capturedPayload.id).toBeUndefined();
    expect(capturedPayload.name).toBe("Updated");
  });

  it("should set and reset loading states", async () => {
    server.use(
      http.patch("http://localhost:3001/api/v1/tests/test-123", () => {
        return HttpResponse.json({ id: "test-123" });
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateTest(), { wrapper });

    await act(async () => {
      await result.current.updateTest("test-123", { name: "Test" } as any, null);
    });

    expect(mockSetIsApiLoading).toHaveBeenCalledWith(true);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
    expect(result.current.isLoading).toBe(false);
  });

  it("should update test variant count", async () => {
    server.use(
      http.patch("http://localhost:3001/api/v1/tests/test-1", () => {
        return HttpResponse.json({ id: "test-1", use_default_variant_count: false });
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateTest(), { wrapper });

    await act(async () => {
      await result.current.updateTestVariantCount("test-1");
    });

    expect(mockSetTestData).toHaveBeenCalled();
    const updatedTestData = mockSetTestData.mock.calls[0][0];
    expect(updatedTestData.find((t: any) => t.id === "test-1").use_default_variant_count).toBe(false);
  });

  it("should send correct payload for variant count update", async () => {
    let capturedPayload: any;

    server.use(
      http.patch("http://localhost:3001/api/v1/tests/:testId", async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({ id: "test-1" });
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateTest(), { wrapper });

    await act(async () => {
      await result.current.updateTestVariantCount("test-1");
    });

    expect(capturedPayload.use_default_variant_count).toBe(false);
  });

  it("should handle API errors gracefully during update", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    server.use(
      http.patch("http://localhost:3001/api/v1/tests/test-123", () => {
        return HttpResponse.error();
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateTest(), { wrapper });

    await act(async () => {
      await result.current.updateTest("test-123", { name: "Test" } as any, null);
    });

    expect(mockUpdateTestdata).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
    consoleSpy.mockRestore();
  });

  it("should handle API errors during variant count update", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    server.use(
      http.patch("http://localhost:3001/api/v1/tests/test-1", () => {
        return HttpResponse.error();
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useUpdateTest(), { wrapper });

    await act(async () => {
      await result.current.updateTestVariantCount("test-1");
    });

    expect(mockSetTestData).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
