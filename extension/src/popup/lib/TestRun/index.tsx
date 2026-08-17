import { useContext } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { selectContext } from "../../context/selectValuesContext";
import { createTestRun, stopTestRun } from "../../../lib/api";

// Re-export API functions for backward compatibility
export { createTestRun, stopTestRun } from "../../../lib/api";

export function useTestRunMutation() {
  const { selectValues } = useContext(selectContext);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (testRunBody: {
      suite_run_id: string | null;
      test_id: string;
      environment_id: string;
    }) => {
      const token = "";
      return createTestRun(token, testRunBody);
    },
    async onMutate(testRunBody) {
      await queryClient.cancelQueries({
        queryKey: ["tests", selectValues.suitesId, selectValues.environmentsId],
      });

      const previousData = queryClient.getQueryData([
        "tests",
        selectValues.suitesId,
        selectValues.environmentsId,
      ]) as { data: Test[] } | undefined;
      queryClient.setQueryData(
        ["tests", selectValues.suitesId, selectValues.environmentsId],
        (oldData: { data: Test[] } | undefined) => {
          if (!oldData || !oldData.data) return oldData
          const optimisticTests = oldData?.data.map((test: Test) => {
            if (test.id === testRunBody.test_id) {
              const optimisticTestRun = {
                id: "new",
                status: "Running",
                suite_run_id: testRunBody.suite_run_id,
                test_id: testRunBody.test_id,
                environment_id: testRunBody.environment_id,
                initiation_type: "Manual",
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              };
              const [_, ...rest] = test.recent_test_runs || [];

              return {
                ...test,
                recent_test_runs: [optimisticTestRun, ...rest],
              };
            }
            return test;
          });
          return {
            data: optimisticTests,
          };
        }
      );
      return { previousData };
    },
    onSettled(testRun) {
      if (testRun)
        queryClient.setQueryData(
          ["tests", selectValues.suitesId, selectValues.environmentsId],
          (oldData: { data: Test[] } | undefined) => {
            if (!oldData || !oldData.data) return oldData;
            return {
              data: oldData?.data.map((test: Test) => {
                if (test.id === testRun.test_id) {
                  const [optTestRun, ...rest] = test.recent_test_runs || [];
                  if (optTestRun.id === "new") {
                    return { ...test, recent_test_runs: [testRun, ...rest] };
                  }
                  console.warn("Optimistic update failed");
                  return {
                    ...test,
                    recent_test_runs: [testRun, optTestRun, ...rest],
                  };
                }
                return test;
              }),
            };
          }
        );
    },
    onError: (_, _variables, context) => {
      queryClient.setQueryData(
        ["tests", selectValues.suitesId, selectValues.environmentsId],
        context?.previousData
      );
    },
  });
}

export function useStopTestRunMutation(test_id: string) {
  const { selectValues } = useContext(selectContext);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (testRunId: string) => {
      const token = "";
      return stopTestRun(token, testRunId);
    },
    async onMutate(_testRunId: string) {
      await queryClient.cancelQueries({
        queryKey: ["tests", selectValues.suitesId, selectValues.environmentsId],
      });
      const previousData = queryClient.getQueryData([
        "tests",
        selectValues.suitesId,
        selectValues.environmentsId,
      ]);
      queryClient.setQueryData(
        ["tests", selectValues.suitesId, selectValues.environmentsId],
        (oldData: { data: Test[] } | undefined) => {
          return {
            data: oldData?.data.map((test: Test) => {
              if (test.id === test_id) {
                const [testRun, ...rest] = test.recent_test_runs || [];
                const optTestRun = { ...testRun, status: "Stopped" };
                console.log("testRun opt after stopping", optTestRun);
                return { ...test, recent_test_runs: [optTestRun, ...rest] };
              }
              return test;
            }),
          };
        }
      );
      return { previousData };
    },
    onError: (_, __, context) => {
      queryClient.setQueryData(
        ["tests", selectValues.suitesId, selectValues.environmentsId],
        context?.previousData
      );
    },
    onSettled: (testRun) => {
      if (testRun)
        queryClient.setQueryData(
          ["tests", selectValues.suitesId, selectValues.environmentsId],
          (oldData: { data: Test[] } | undefined) => {
            return {
              data: oldData?.data.map((test: Test) => {
                if (test.id === test_id) {
                  const [_oldTestRun, ...rest] = test.recent_test_runs || [];
                  return { ...test, recent_test_runs: [testRun, ...rest] };
                }
                return test;
              }),
            };
          }
        );
    },
  });
}
