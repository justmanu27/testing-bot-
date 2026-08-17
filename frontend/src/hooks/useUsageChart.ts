/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback } from "react";
import { UsageChartDataType } from "../utils/typesInterface";
import { useApi } from "./useApi";

const useUsageChart = () => {
  const { request } = useApi();
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [usageChartData, setUsageChartData] =
    useState<UsageChartDataType | null>(null);

  const fetchUsageChart = useCallback(
    async (suite_id: string, environment_id: string) => {
      try {
        setIsLoading(true);

        let isCached = false;

        // first get cached data
        try {
          const cachedData = await request({
            url: `/v1/analytics/trending/usage/cached?suite_id=${suite_id}&environment_id=${environment_id}`,
            method: "GET",
          });
          if (cachedData) {
            setUsageChartData(cachedData);
            setIsLoading(false);
            isCached = true;
          }
        } catch (error: unknown) {
          // ignore errors from cached data
          console.error({ error });
        }

        // then get fresh data
        const data = await request(
          {
            url: `/v1/analytics/trending/usage?suite_id=${suite_id}&environment_id=${environment_id}`,
            method: "GET",
          },
          { ignore503: isCached }
        );
        setUsageChartData(data);

      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return { fetchUsageChart, usageChartData, error, isLoading };
};

export default useUsageChart;
