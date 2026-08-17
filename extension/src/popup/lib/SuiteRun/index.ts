import { useMutation } from "@tanstack/react-query";

import { getLocalStorage } from "../../../utils";
import { createSuiteRun } from "../../../lib/api";

// Re-export API functions for backward compatibility
export { createSuiteRun } from "../../../lib/api";

export function useSuiteRunMutation() {
  return useMutation({
    mutationFn: async () => {
      const token = "";
      const suite = getLocalStorage("suite");
      const environment = getLocalStorage("environment");
      return createSuiteRun(token, {
        suite_id: suite?.id,
        environment_id: environment?.id,
      });
    },
    // TODO: Add onMutate to update the cache with the new suite run
    // onMutate: () => {

    // }
  });
}
