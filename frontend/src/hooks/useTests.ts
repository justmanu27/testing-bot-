/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext, useRef } from "react";
import { GlobalStateType, TestType, TestRunType } from "../utils/typesInterface";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";

// Assuming request is a utility function you've created to make HTTP requests
// Make sure to type it accordingly

const useTests = () => {
  const [error, setError] = useState<Error | null>(null);
  const [isTestsLoading, setIsTestsLoading] = useState<boolean>(false);
  const [isTestLoading, setIsTestLoading] = useState<boolean>(false);
  const { setTestData } = useContext(GlobalStateContext) as GlobalStateType;
  const latestRequestIdRef = useRef<number>(0);

  const { request } = useApi();
  const fetchTests = useCallback(
    async (suite: string | null, environmentId: string | null, isLoading = true, onComplete?: () => void) => {

      // Increment request ID to track the latest request
      const currentRequestId = ++latestRequestIdRef.current;

      let query = "";
      if (environmentId) {
        query = `?environment_id=${environmentId}`;
      }

      try {
        if (isLoading) {
          setIsTestsLoading(true);
        }

        const data = await request({
          url: `/v1/suites/${suite}/tests${query}`,
          method: "GET",
        });

        // If this is not the latest request, ignore the response
        if (currentRequestId !== latestRequestIdRef.current) {
          return;
        }

        const treatedData = data?.data?.map((test: TestType & { recent_test_runs?: TestRunType[] }) => {
          const test_runs = test?.recent_test_runs?.sort((a: TestRunType, b: TestRunType) => {
            const dateA = new Date(a?.created_at).getTime();
            const dateB = new Date(b?.created_at).getTime();
            return dateA - dateB;
          });

          return {
            ...test,
            status: test_runs?.[test_runs.length - 1]?.status ?? test.status,
            testRunId: test_runs?.[test_runs.length - 1]?.id,
            test_runs: test_runs,
          };
        });

        setTestData(treatedData);
      } catch (error: unknown) {
        // Only update error state if this is the latest request
        if (currentRequestId === latestRequestIdRef.current) {
          console.error({ error });
          setTestData([]);
        }
      } finally {
        // Only update loading state if this is the latest request
        if (currentRequestId === latestRequestIdRef.current) {
          setIsTestsLoading(false);
          onComplete?.();
        }
      }
    },
    []
  );

  const fetchTest = useCallback(
    async (testId: string) => {
      try {
        setIsTestLoading(true);
        const data = await request({
          url: `/v1/tests/${testId}`,
          method: "GET",
        });
        return data;
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsTestLoading(false);
      }
    },
    []
  );

  return { fetchTests, fetchTest, error, isTestsLoading, isTestLoading };
};

export default useTests;
