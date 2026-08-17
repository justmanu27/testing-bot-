import { useQueries } from "@tanstack/react-query";

import { getLocalStorage } from "../../utils";
import { useSuiteRunMutation } from "../lib/SuiteRun";
import { useGetTestsQuery } from "../lib/Test";
import { getVariantsOfTest } from "../lib/Variant";
import useRunTest from "./useRunTest";

/**
 * Sends a message to the background script to open several tabs to run all tests on them.
 */
export default function useRunAllTests() {
  const { runSuite } = useRunTest();

  const suite = getLocalStorage("suite");
  const { data: tests, isPending: testsPending } = useGetTestsQuery(suite?.id);

  const variantResults = useQueries({
    queries:
      tests?.data?.map((test) => ({
        queryKey: ["variants", test.id],
        queryFn: async () => {
          const token = "";
          return getVariantsOfTest(token, test.id);
        },
        staleTime: Number.POSITIVE_INFINITY,
        enabled: !!test.id && test.id.startsWith("tst"),
      })) || [],
    combine: (results) => ({
      data: results.map((result) => result.data?.data),
      pending: results.some((result) => result.isPending),
    }),
  });

  const { mutateAsync: createSuiteRun } = useSuiteRunMutation();

  async function runAllTests() {
    try {
      if (variantResults.pending) return;

      const suiteRun = await createSuiteRun();

      const testList = [];
      const variantsList = [];

      for (const [i, test] of tests?.data?.entries() || []) {
        const variants = variantResults.data[i];
        if (!variants) continue;

        testList.push(test);
        variantsList.push(variants);
      }

      await runSuite(variantsList, testList, {
        active: false,
        shouldRemoveAfter: true,
        suiteRunId: suiteRun.id,
      });
    } catch (error) {
      console.error("Error running all tests", error);
    }
  }

  return { isDisabled: variantResults.pending || testsPending, runAllTests };
}
