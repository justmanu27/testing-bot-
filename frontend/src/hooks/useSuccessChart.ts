/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback } from "react";
import { SuccessChartDataType } from "../utils/typesInterface";
import { useApi } from "./useApi";

const useSuccessChart = () => {
  const { request } = useApi();
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [successChartData, setSuccessChartdata] =
    useState<SuccessChartDataType | null>(null);

  const fetchSuccessChart = useCallback(
    async (suite_id: string, environment_id: string) => {
      try {
        setIsLoading(true);

        let isCached = false;

        // first get cached data
        try {
          const cachedData = await request({
            url: `/v1/analytics/trending/success/cached?suite_id=${suite_id}&environment_id=${environment_id}`,
            method: "GET",
          });
          if (cachedData) {
            setSuccessChartdata(cachedData);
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
            url: `/v1/analytics/trending/success?suite_id=${suite_id}&environment_id=${environment_id}`,
            method: "GET",
          },
          { ignore503: isCached }
        );
        setSuccessChartdata(data);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return { successChartData, fetchSuccessChart, error, isLoading };
};

export default useSuccessChart;
