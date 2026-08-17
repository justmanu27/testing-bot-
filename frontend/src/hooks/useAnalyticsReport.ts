/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback } from "react";
import { AnalyticsReportType } from "../utils/typesInterface";
import { useApi } from "./useApi";

// Assuming request is a utility function you've created to make HTTP requests
// Make sure to type it accordingly

const useAnalyticsReport = () => {
  const { request } = useApi();
  const [data, setData] = useState<AnalyticsReportType>();
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalyticsReport = useCallback(
    async (suite_run_id: string) => {
      setLoading(true);
      try {
        const data = await request({
          url: `/v1/analytics/report?suite_run_id=${suite_run_id}`,
          method: "GET",
        });
        setData(data);
        return data;
      } catch (error: unknown) {
        console.error("Error fetching analytics report", error);
        const axiosError = error as { response?: { status?: number } };
        if (axiosError.response && axiosError.response.status == 404) {
          setError("NOT_FOUND");
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const fetchAnalyticsReportFailureCategoriesCSV = useCallback(
    async (suite_run_id: string) => {
      try {
        const data = await request({
          url: `/v1/analytics/report/failure_categories_csv?suite_run_id=${suite_run_id}`,
          method: "GET",
        });
        return data;
      } catch (error: unknown) {
        console.error("Error fetching analytics report", error);
      }
    },
    []
  );

  return { error, fetchAnalyticsReport, loading, data, fetchAnalyticsReportFailureCategoriesCSV };
};

export default useAnalyticsReport;
