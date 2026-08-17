/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { PerformanceChartDataType } from "../utils/typesInterface";
import { useApi } from "./useApi";

const usePerformanceChart = () => {
  const { request } = useApi();
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [performanceChartData, setPerformanceChartData] =
    useState<PerformanceChartDataType | null>(null);

  const fetchPerformanceChart = useCallback(
    async (suite_id: string, environment_id: string) => {
      try {
        setIsLoading(true);

        let isCached = false;

        // first get cached data
        try {
          const cachedData = await request({
            url: `/v1/analytics/trending/performance/cached?suite_id=${suite_id}&environment_id=${environment_id}`,
            method: "GET",
          });
          if (cachedData) {
            setPerformanceChartData(cachedData);
            setIsLoading(false);
            isCached = true;
          }
        } catch (error: unknown) {
          // ignore errors from cached data
          console.error({ error });
        }

        // then get fresh data
        const data = await request({
          url: `/v1/analytics/trending/performance?suite_id=${suite_id}&environment_id=${environment_id}`,
          method: "GET",
          },
          { ignore503: isCached }
        );
        setPerformanceChartData(data);

      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return { performanceChartData, fetchPerformanceChart, error, isLoading };
};

export default usePerformanceChart;
