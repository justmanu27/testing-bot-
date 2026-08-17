import { getLocalStorage } from "@utils/index";

import { playRecord, playSuite } from "../Actions";
import { useTestRunMutation } from "../lib/TestRun";

/**
 * Sends a message to the background script to open a tab and run a test on it.
 */
export default function useRunTest() {
  const { mutateAsync: createTestRun, isPending: testRunPending } =
    useTestRunMutation();

  async function runTest(
    variants: Variant[] | undefined,
    test: Test,
    // eslint-disable-next-line unicorn/no-object-as-default-parameter
    options: {
      active?: boolean;
      shouldRemoveAfter?: boolean;
      suiteRunId?: string | null;
    } = {
        active: false,
        shouldRemoveAfter: true,
        suiteRunId: null,
      }
  ) {
    console.log("Running test", options);

    try {
      const token = "";

      const testRun = await createTestRun({
        test_id: test.id,
        environment_id: getLocalStorage("environment")?.id,
        suite_run_id: options.suiteRunId ?? null,
      });

      if (variants)
        playRecord({
          variants,
          test,
          initialURL: getLocalStorage("environment")?.url,
          environment: getLocalStorage("environment"),
          shouldRemoveAfter: options.shouldRemoveAfter,
          tabConfig: { active: options.active },
          evaluation: {
            test_run_id: testRun.id,
            selector_id: getLocalStorage("bot")?.selector_id,
            token,
          },
          openTabs: true,
        });
    } catch (error) {
      console.log(`Error: ${error}`);
    }
  }

  async function runSuite(
    variantsList: Variant[][] | undefined,
    tests: Test[],
    // eslint-disable-next-line unicorn/no-object-as-default-parameter
    options: {
      active?: boolean;
      shouldRemoveAfter?: boolean;
      suiteRunId?: string | null;
    } = {
        active: false,
        shouldRemoveAfter: true,
        suiteRunId: null,
      }
  ) {
    console.log("Running test", options);

    try {
      const token = "";

      const items = [];
      for (let i = 0; i < tests.length; i++) {
        const test = tests[i];
        const variants = variantsList?.[i];

        const testRun = await createTestRun({
          test_id: test.id,
          environment_id: getLocalStorage("environment")?.id || "",
          suite_run_id: options.suiteRunId ?? null,
        });

        if (variants) {
          items.push({
            variants,
            test,
            initialURL: getLocalStorage("environment")?.url,
            environment: getLocalStorage("environment"),
            shouldRemoveAfter: options.shouldRemoveAfter,
            tabConfig: { active: options.active },
            evaluation: {
              test_run_id: testRun.id,
              selector_id: getLocalStorage("bot")?.selector_id,
              token,
            },
          });
        }
      }

      playSuite(items);
    } catch (error) {
      console.log(`Error: ${error}`);
    }
  }

  return {
    runTest,
    runSuite,
    disabled: testRunPending,
  };
}
