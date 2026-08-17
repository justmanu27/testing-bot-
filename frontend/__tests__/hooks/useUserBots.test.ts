import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import useUserBots from "@/hooks/useUserBots";
import { http, HttpResponse } from "msw";
import { server } from "../../__mocks__/handlers";

describe("useUserBots", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should initialize with default values", () => {
    const { result } = renderHook(() => useUserBots());

    expect(result.current.isLoading).toBe(false);
    expect(result.current.userBots).toEqual([]);
    expect(typeof result.current.fetchUserBots).toBe("function");
  });

  it("should fetch user bots successfully", async () => {
    const mockData = {
      organization: [
        {
          id: "org-1",
          name: "My Org",
          slug: "my-org",
          bots: [
            { id: "bot-1", name: "Org Bot 1" },
            { id: "bot-2", name: "Org Bot 2" },
          ],
        },
      ],
      personal: [{ id: "bot-3", name: "Personal Bot 1" }],
    };

    server.use(
      http.get("http://localhost:3001/api/v1/bots/transfer/all", () => {
        return HttpResponse.json(mockData);
      }),
    );

    const { result } = renderHook(() => useUserBots());

    await act(async () => {
      await result.current.fetchUserBots();
    });

    expect(result.current.userBots).toHaveLength(3);
    // Org bots should have org info
    const orgBot = result.current.userBots.find((b: any) => b.id === "bot-1");
    expect(orgBot).toHaveProperty("org_id", "org-1");
    expect(orgBot).toHaveProperty("org_name", "My Org");
    expect(orgBot).toHaveProperty("org_slug", "my-org");
    // Personal bot should not have org info
    const personalBot = result.current.userBots.find((b: any) => b.id === "bot-3");
    expect(personalBot).not.toHaveProperty("org_id");
  });

  it("should handle multiple organizations", async () => {
    const mockData = {
      organization: [
        {
          id: "org-1",
          name: "Org 1",
          slug: "org-1",
          bots: [{ id: "bot-1", name: "Bot 1" }],
        },
        {
          id: "org-2",
          name: "Org 2",
          slug: "org-2",
          bots: [{ id: "bot-2", name: "Bot 2" }],
        },
      ],
      personal: [],
    };

    server.use(
      http.get("http://localhost:3001/api/v1/bots/transfer/all", () => {
        return HttpResponse.json(mockData);
      }),
    );

    const { result } = renderHook(() => useUserBots());

    await act(async () => {
      await result.current.fetchUserBots();
    });

    expect(result.current.userBots).toHaveLength(2);
    expect((result.current.userBots[0] as any).org_id).toBe("org-1");
    expect((result.current.userBots[1] as any).org_id).toBe("org-2");
  });

  it("should handle empty response", async () => {
    const mockData = {
      organization: [],
      personal: [],
    };

    server.use(
      http.get("http://localhost:3001/api/v1/bots/transfer/all", () => {
        return HttpResponse.json(mockData);
      }),
    );

    const { result } = renderHook(() => useUserBots());

    await act(async () => {
      await result.current.fetchUserBots();
    });

    expect(result.current.userBots).toEqual([]);
  });

  it("should handle API errors gracefully", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    server.use(
      http.get("http://localhost:3001/api/v1/bots/transfer/all", () => {
        return HttpResponse.error();
      }),
    );

    const { result } = renderHook(() => useUserBots());

    await act(async () => {
      await result.current.fetchUserBots();
    });

    expect(result.current.userBots).toEqual([]);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("should combine org and personal bots", async () => {
    const mockData = {
      organization: [
        {
          id: "org-1",
          name: "Test Org",
          slug: "test-org",
          bots: [{ id: "org-bot-1", name: "Org Bot" }],
        },
      ],
      personal: [
        { id: "personal-bot-1", name: "Personal Bot" },
        { id: "personal-bot-2", name: "Another Personal Bot" },
      ],
    };

    server.use(
      http.get("http://localhost:3001/api/v1/bots/transfer/all", () => {
        return HttpResponse.json(mockData);
      }),
    );

    const { result } = renderHook(() => useUserBots());

    await act(async () => {
      await result.current.fetchUserBots();
    });

    expect(result.current.userBots).toHaveLength(3);
    // Org bot comes first
    expect(result.current.userBots[0].id).toBe("org-bot-1");
    // Personal bots follow
    expect(result.current.userBots[1].id).toBe("personal-bot-1");
    expect(result.current.userBots[2].id).toBe("personal-bot-2");
  });
});
