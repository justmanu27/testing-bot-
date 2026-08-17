import { useMutation, useQuery } from "@tanstack/react-query";

import { setLocalStorage } from "../../../utils";
import { createSuite, getSuitesOfBot } from "../../../lib/api";

// Re-export API functions for backward compatibility
export { createSuite, getSuitesOfBot } from "../../../lib/api";

export function useGetSuitesOfBotQuery(bot_id: string | null) {
  return useQuery({
    queryKey: ["suites", bot_id],
    queryFn: async () => {
      const token = "";
      return getSuitesOfBot(token, bot_id as string);
    },
    enabled: !!bot_id,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useSuiteMutation() {
  return useMutation({
    mutationFn: async (bot_id: string) => {
      const token = "";
      return createSuite(token, {
        name: "My First Suite",
        bot_id,
      });
    },
    onSuccess(data) {
      setLocalStorage("suite", data);
    },
  });
}
