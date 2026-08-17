/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { 
  OverviewCurrentlyRunning,
  OverviewScheduledSuiteRuns,
  OverviewSuspend,
  OverviewAll,
  GlobalStateType
 } from "../utils/typesInterface";
import { useApi } from "./useApi";
import { GlobalStateContext } from "@/globalState";

const useOverview = () => {
  const { request } = useApi();

  const [overviewCurrentlyRunningData, setOverviewCurrentlyRunningData] = useState<OverviewCurrentlyRunning | null>(null);
  const [isOverviewCurrentlyRunningLoading, setIsOverviewCurrentlyRunningLoading] = useState<boolean>(false);

  const [overviewScheduledSuiteRunsData, setOverviewScheduledSuiteRunsData] = useState<OverviewScheduledSuiteRuns | null>(null);
  const [isOverviewScheduledSuiteRunsLoading, setIsOverviewScheduledSuiteRunsLoading] = useState<boolean>(false);

  const [overviewSuspendData, setOverviewSuspendData] = useState<OverviewSuspend | null>(null);
  const [isOverviewSuspendLoading, setIsOverviewSuspendLoading] = useState<boolean>(false);
  
  const [overviewAllData, setOverviewAllData] = useState<OverviewAll | null>(null);
  const [isOverviewAllLoading, setIsOverviewAllLoading] = useState<boolean>(false);

  const {
    setBotLists,
    setSuiteLists,
    setEnvironmentLists
  } = useContext(GlobalStateContext) as GlobalStateType;

  const fetchOverviewCurrentlyRunning = useCallback(
    async (setLoading: boolean = true) => {
      try {
        if (setLoading) {
          setIsOverviewCurrentlyRunningLoading(true);
        }

        // fetch data
        const data = await request(
          {
            url: `/v1/analytics/overview/currently_running`,
            method: "GET",
          },
        );
        setOverviewCurrentlyRunningData(data);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsOverviewCurrentlyRunningLoading(false);
      }
    },
    []
  );

  const fetchOverviewScheduledSuiteRuns = useCallback(
    async () => {
      try {
        setIsOverviewScheduledSuiteRunsLoading(true);

        // fetch data
        const data = await request(
          {
            url: `/v1/analytics/overview/scheduled_suite_runs`,
            method: "GET",
          },
        );
        setOverviewScheduledSuiteRunsData(data);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsOverviewScheduledSuiteRunsLoading(false);
      }
    },
    []
  );

  const fetchOverviewSuspend = useCallback(
    async (isLoading: boolean = true) => {
      try {
        if (isLoading) {
          setIsOverviewSuspendLoading(true);
        }

        // fetch data
        const data = await request(
          {
            url: `/v1/analytics/overview/suspend`,
            method: "GET",
          },
        );
        setOverviewSuspendData(data);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsOverviewSuspendLoading(false);
      }
    },
    []
  );

  const fetchOverviewAll = useCallback(
    async () => {
      try {
        setIsOverviewAllLoading(true);

        let isCached = false;

        // first get cached data
        try {
          const cachedData = await request({
            url: `/v1/analytics/overview/all/cached`,
            method: "GET",
          });
          if (cachedData) {
            setOverviewAllData(cachedData);
            setBotLists(cachedData.all_bots);
            setSuiteLists(cachedData.all_suites);
            setEnvironmentLists(cachedData.all_environments);
            setIsOverviewAllLoading(false);
            isCached = true;
          }
        } catch (error: unknown) {
          // ignore errors from cached data
          console.error({ error });
        }

        // then get fresh data
        const data = await request(
          {
            url: `/v1/analytics/overview/all`,
            method: "GET",
          },
          { ignore503: isCached }
        );
        if (data) {
          setOverviewAllData(data);
          setBotLists(data.all_bots);
          setSuiteLists(data.all_suites);
          setEnvironmentLists(data.all_environments);
        }

      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsOverviewAllLoading(false);
      }
    },
    []
  );

  return { 
    overviewCurrentlyRunningData, 
    setOverviewCurrentlyRunningData,
    fetchOverviewCurrentlyRunning, 
    overviewScheduledSuiteRunsData, 
    setOverviewScheduledSuiteRunsData,
    fetchOverviewScheduledSuiteRuns, 
    overviewSuspendData, 
    setOverviewSuspendData,
    fetchOverviewSuspend, 
    overviewAllData, 
    setOverviewAllData,
    fetchOverviewAll, 
    isOverviewCurrentlyRunningLoading,
    isOverviewScheduledSuiteRunsLoading,
    isOverviewSuspendLoading,
    isOverviewAllLoading
  };
};

export default useOverview;