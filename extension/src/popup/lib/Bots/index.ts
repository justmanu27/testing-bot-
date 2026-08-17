import { useMutation, useQuery } from "@tanstack/react-query";

import { setLocalStorage } from "../../../utils";
import { createBot, getAllBots } from "../../../lib/api";

// Re-export API functions for backward compatibility
export { createBot, getAllBots } from "../../../lib/api";

export function useGetAllBotsQuery() {
  const userId = "system";
  const orgId = "";

  return useQuery({
    queryKey: ["bots"],
    queryFn: async () => {
      const token = "";
      return getAllBots(token, userId, orgId);
    },
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useBotMutation() {
  const userId = "system";
  const orgId = "";

  return useMutation({
    async mutationFn() {
      const token = "";
      return createBot(token, {
        name: "My First Bot",
        user_id: userId,
        organization_id: orgId || null,
      });
    },
    onSuccess(data) {
      setLocalStorage("bot", data);
    },
  });
}
