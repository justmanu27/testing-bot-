import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import React from "react";
import useAddSuite from "@/hooks/useAddSuite";
import { GlobalStateContext } from "@/globalState";
import { http, HttpResponse } from "msw";
import { server } from "../../__mocks__/handlers";

// Create a wrapper component that provides the GlobalStateContext
const createWrapper = (contextValue: any) => {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(GlobalStateContext.Provider, { value: contextValue }, children);
};

describe("useAddSuite", () => {
  const mockAddSuiteRow = vi.fn();
  const mockSetLoaderMessage = vi.fn();
  const mockSetIsApiLoading = vi.fn();
  const mockSetSelectedSuite = vi.fn();

  const defaultContextValue = {
    addSuiteRow: mockAddSuiteRow,
    setLoaderMessage: mockSetLoaderMessage,
    setIsApiLoading: mockSetIsApiLoading,
    setSelectedSuite: mockSetSelectedSuite,
    suiteLists: [],
    selectedEnvironment: { id: "env-1" },
    userId: "test-user-id",
    organizationId: undefined,
    updateSuiteRow: vi.fn(),
    deleteSuiteRow: vi.fn(),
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
    defaultGeneratingMessage: "",
    setDefaultGeneratingMessage: vi.fn(),
    defaultGeneratingDescription: "",
    setDefaultGeneratingDescription: vi.fn(),
    selectedSuite: null,
    setSelectedBot: vi.fn(),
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

  it("should initialize with default values", () => {
    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddSuite(), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.addSuite).toBe("function");
    expect(typeof result.current.generateSuiteFromCSV).toBe("function");
    expect(typeof result.current.checkGenerateSuiteEligibility).toBe("function");
    expect(typeof result.current.importSuiteFromBot).toBe("function");
  });

  it("should add suite and call addSuiteRow on success", async () => {
    const mockSuiteResponse = {
      id: "new-suite-id",
      name: "New Suite",
      status: "active",
      status_info: null,
      default_success_criteria: "Pass all tests",
      default_variant_count: 3,
      default_iteration_count: 5,
      default_variant_language_settings: [{ language: "en", count: 3 }],
    };

    server.use(
      http.post("http://localhost:3001/api/v1/suites", () => {
        return HttpResponse.json(mockSuiteResponse);
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddSuite(), { wrapper });

    await act(async () => {
      await result.current.addSuite({
        bot_id: "bot-1",
        name: "New Suite",
        default_success_criteria: "Pass all tests",
      });
    });

    expect(mockSetLoaderMessage).toHaveBeenCalledWith("Generating Suite...");
    expect(mockSetIsApiLoading).toHaveBeenCalledWith(true);
    expect(mockAddSuiteRow).toHaveBeenCalled();
    expect(mockSetLoaderMessage).toHaveBeenLastCalledWith(null);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
  });

  it("should check generate suite eligibility", async () => {
    const mockEligibility = { eligible: true };

    server.use(
      http.get("http://localhost:3001/api/v1/bots/bot-1/generation/eligible", () => {
        return HttpResponse.json(mockEligibility);
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddSuite(), { wrapper });

    let eligibilityResult: any;

    await act(async () => {
      eligibilityResult = await result.current.checkGenerateSuiteEligibility("bot-1");
    });

    expect(eligibilityResult).toEqual(mockEligibility);
  });

  it("should import suite from bot", async () => {
    const mockImportedSuite = {
      id: "imported-suite-id",
      name: "Imported Suite",
      status: "active",
      status_info: null,
      default_success_criteria: "Criteria",
      default_variant_count: 2,
      default_iteration_count: 3,
      default_variant_language_settings: [],
    };

    server.use(
      http.post("http://localhost:3001/api/v1/suites/import", () => {
        return HttpResponse.json(mockImportedSuite);
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddSuite(), { wrapper });

    await act(async () => {
      await result.current.importSuiteFromBot("source-suite-id", "target-bot-id", true);
    });

    expect(mockSetLoaderMessage).toHaveBeenCalledWith("Importing Suite from Bot...");
    expect(mockAddSuiteRow).toHaveBeenCalled();
  });

  it("should handle API errors gracefully when adding suite", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    server.use(
      http.post("http://localhost:3001/api/v1/suites", () => {
        return HttpResponse.error();
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddSuite(), { wrapper });

    await act(async () => {
      await result.current.addSuite({
        bot_id: "bot-1",
        name: "New Suite",
      });
    });

    expect(mockAddSuiteRow).not.toHaveBeenCalled();
    expect(mockSetLoaderMessage).toHaveBeenLastCalledWith(null);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
    consoleSpy.mockRestore();
  });

  it("should reset loading state after import error", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    server.use(
      http.post("http://localhost:3001/api/v1/suites/import", () => {
        return HttpResponse.error();
      }),
    );

    const wrapper = createWrapper(defaultContextValue);
    const { result } = renderHook(() => useAddSuite(), { wrapper });

    await act(async () => {
      await result.current.importSuiteFromBot("suite-id", "bot-id", false);
    });

    expect(mockSetLoaderMessage).toHaveBeenLastCalledWith(null);
    expect(mockSetIsApiLoading).toHaveBeenLastCalledWith(false);
    consoleSpy.mockRestore();
  });
});
