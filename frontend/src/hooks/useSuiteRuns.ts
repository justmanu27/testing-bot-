/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { TestRunType, SuiteRunType, RebaselineData } from "../utils/typesInterface";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";
import { GlobalStateType } from "../utils/typesInterface";

const useSuiteRuns = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isScheduleLoading, setIsScheduleLoading] = useState<boolean>(false);
  const [suiteTestRuns, setSuiteTestRuns] = useState<TestRunType[]>([]);
  const [suiteRunData, setSuiteRunData] = useState<SuiteRunType[]>([]);
  const [totalPages, setTotalPages] = useState<number>(0);
  const { setSuiteRunSchedule, setIsApiLoading } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const fetchSuiteRuns = useCallback(
    async (
      suite: string | null,
      environmentId: string | null,
      page: number = 1,
      limit: number = 1,
      setLoader: boolean = false,
      onComplete?: () => void
    ) => {
      if (setLoader) {
        setIsLoading(true);
        setIsApiLoading(true);
      }

      let query = `?limit=${limit}&page=${page}`;
      if (environmentId) {
        query = `${query}&environment_id=${environmentId}`;
      }

      try {
        const data = await request({
          url: `/v1/suites/${suite}/suite_runs${query}`,
          method: "GET",
        });

        setSuiteRunData(data?.data);
        setTotalPages(data?.pagination?.total_pages);
        setSuiteTestRuns(data?.data?.[0]?.test_runs || []);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        if (setLoader) {
          setIsLoading(false);
          setIsApiLoading(false);
        }
        onComplete?.();
      }
    },
    []
  );

  const deleteSuiteRun = useCallback(
    async (suite_run_id: string, onComplete?: () => void) => {
      setIsLoading(true);
      setIsApiLoading(true);
      try {
        await request({
          url: `/v1/suite_runs/${suite_run_id}`,
          method: "DELETE",
        });
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
        setIsApiLoading(false);
        onComplete?.();
      }
    },
    []
  );

  const fetchSuiteRunSchedule = useCallback(
    async (suite_id: string, environment_id: string) => {
      try {
        setIsScheduleLoading(true);
        const data = await request({
          url: `/v1/suite_runs/schedules?suite_id=${suite_id}&environment_id=${environment_id}`,
          method: "GET",
        });

        setSuiteRunSchedule(data);
      } catch (error: unknown) {
        // check if 404 error, if so ignore it
        const axiosError = error as { response?: { status?: number } };
        if (axiosError?.response?.status !== 404) {
          console.error({ error });
        }
        setSuiteRunSchedule(null);
      } finally {
        setIsScheduleLoading(false);
      }
    },
    []
  );

  const createSuiteRunSchedule = useCallback(
    async (
      suite_id: string,
      environment_id: string,
      schedule: string,
      timezone: string | null,
      concurrency_limit: number
    ) => {
      try {
        setIsScheduleLoading(true);
        const data = await request({
          url: `/v1/suite_runs/schedules`,
          method: "POST",
          data: {
            suite_id,
            environment_id,
            schedule,
            timezone: timezone || "UTC",
            concurrency_limit: concurrency_limit,
          },
        });
        setSuiteRunSchedule(data);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsScheduleLoading(false);
      }
    },
    []
  );

  const updateSuiteRunSchedule = useCallback(
    async (schedule_id: string, scheduleData: string, new_timezone: string | null, concurrency_limit: number) => {
      try {
        setIsScheduleLoading(true);
        const data = await request({
          url: `/v1/suite_runs/schedules/${schedule_id}`,
          method: "PATCH",
          data: {
            schedule: scheduleData,
            timezone: new_timezone || "UTC",
            concurrency_limit: concurrency_limit,
          },
        });
        setSuiteRunSchedule(data);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsScheduleLoading(false);
      }
    },
    []
  );

  const deleteSuiteRunSchedule = useCallback(
    async (schedule_id: string) => {
      try {
        setIsScheduleLoading(true);
        await request({
          url: `/v1/suite_runs/schedules/${schedule_id}`,
          method: "DELETE",
        });
        setSuiteRunSchedule(null);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsScheduleLoading(false);
      }
    },
    []
  );

  const updateSuiteRun = useCallback(
    async (suite_run_id: string, name: string, description: string, onComplete?: () => void) => {
      setIsLoading(true);
      try {
        await request({
          url: `/v1/suite_runs/${suite_run_id}`,
          method: "PATCH",
          data: {
            name,
            description,
          },
        });
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
        onComplete?.();
      }
    },
    []
  );

  const executeSuiteRun = useCallback(
    async (suite_id: string, environment_id: string, maxReplayTabs: number) => {
      setIsLoading(true);
      try {
        const data = await request({
          url: `/v1/suite_runs/execute`,
          method: "POST",
          data: {
            suite_id,
            environment_id,
            initiation_type: "Manual",
            concurrency_limit: maxReplayTabs,
          },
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

  const stopSuiteRun = useCallback(
    async (suite_run_id: string) => {
      try {
        const data = await request({
          url: `/v1/suite_runs/${suite_run_id}/stop`,
          method: "POST",
        });
        return data;
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  const stopAllRuns = useCallback(async () => {
    try {
      const data = await request({
        url: `/v1/suite_runs/stop_all`,
        method: "POST",
      });
      return data;
    } catch (error: unknown) {
      console.error({ error });
    }
  }, []);

  const rebaselineSuiteRun = useCallback(
    async (suite_run_id: string, data: RebaselineData) => {
      try {
        setIsLoading(true);
        const response = await request({
          url: `/v1/suite_runs/${suite_run_id}/rebaseline`,
          method: "POST",
          data,
        });
        return response;
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const fetchSuiteRun = useCallback(
    async (suite_run_id: string) => {
      try {
        setIsLoading(true);
        const data = await request({
          url: `/v1/suite_runs/${suite_run_id}`,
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

  return {
    stopAllRuns,
    stopSuiteRun,
    suiteTestRuns,
    fetchSuiteRuns,
    deleteSuiteRun,
    totalPages,
    isLoading,
    suiteRunData,
    setSuiteRunData,
    updateSuiteRun,
    fetchSuiteRunSchedule,
    createSuiteRunSchedule,
    updateSuiteRunSchedule,
    deleteSuiteRunSchedule,
    executeSuiteRun,
    rebaselineSuiteRun,
    fetchSuiteRun,
    isScheduleLoading,
  };
};

export default useSuiteRuns;
