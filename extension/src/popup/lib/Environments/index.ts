import Browser from "webextension-polyfill";

import { useMutation, useQuery } from "@tanstack/react-query";

import { setLocalStorage } from "../../../utils";
import {
  createEnvironment as createEnvironmentApi,
  getEnvironmentsOfBot,
  getEnvironment,
} from "../../../lib/api";

// Re-export API functions for backward compatibility
export { getEnvironmentsOfBot, getEnvironment } from "../../../lib/api";

/**
 * Creates an environment with the current tab's URL.
 * This wrapper adds browser-specific logic to get the URL from the active tab.
 */
export async function createEnvironment(
  token: string,
  params: { name: string; bot_id: string }
): Promise<Environment> {
  const [tab] = await Browser.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (!tab || !tab.id) throw new Error("Couldn't get the tab's URL");

  const url = await Browser.tabs
    .sendMessage(tab.id, {
      type: "getInitialURL",
    })
    .catch((error) => {
      console.error('Failed to get initial URL from tab:', error);
      return undefined;
    });

  return createEnvironmentApi(token, {
    name: params.name,
    bot_id: params.bot_id,
    url,
  });
}

export function useEnvironmentMutation() {
  return useMutation({
    mutationFn: async (bot_id: string) => {
      const token = "";
      return createEnvironment(token, { name: "Default Environment", bot_id });
    },
    onSuccess(data) {
      setLocalStorage("environment", data);
    },
  });
}

export function useGetEnvironmentsOfBotQuery(bot_id: string | null) {
  return useQuery({
    queryKey: ["environments", bot_id],
    queryFn: async () => {
      const token = "";
      return getEnvironmentsOfBot(token, bot_id as string);
    },
    enabled: !!bot_id,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useGetEnvironment(environment_id: string | null) {
  return useQuery({
    queryKey: ["environment", environment_id],
    queryFn: async () => {
      const token = "";
      return getEnvironment(token, environment_id as string);
    },
    enabled: !!environment_id,
    staleTime: Number.POSITIVE_INFINITY,
  });
}
