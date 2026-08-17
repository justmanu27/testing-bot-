/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback } from "react";
import { useApi } from "./useApi";

const useTestRun = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const { request } = useApi();

  const fetchTestRun = useCallback(
    async (test_run_id: string) => {
      setIsLoading(true);
      try {
        const data = await request({
          url: `/v1/test_runs/${test_run_id}`,
          method: "GET",
        });
        return data;
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const deleteTestRun = useCallback(
    async (test_run_id: string) => {
      setIsLoading(true);
      try {
        await request({
          url: `/v1/test_runs/${test_run_id}`,
          method: "DELETE",
        });
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const stopTestRun = useCallback(
    async (test_run_id: string) => {
      setIsLoading(true);
      try {
        await request({
          url: `/v1/test_runs/${test_run_id}/stop`,
          method: "POST",
        });
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return { fetchTestRun, deleteTestRun, stopTestRun, isLoading };
};

export default useTestRun;
