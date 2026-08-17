/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback } from "react";
import { useApi } from "./useApi";
import { SpecificSuiteDataType } from "../utils/typesInterface";

const useSpecificSuite = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<boolean>(false);
  const { request } = useApi();

  const [specificSuiteData, setSpecificSuiteData] = useState<SpecificSuiteDataType>({
    reporting_comparison_suite_run_id: "",
    reporting_comparison_environment_id: "",
    reporting_comparison_configuration: "",
    reporting_performance_threshold_percent: 0,
    reporting_performance_threshold_seconds: 0,
  });

  const fetchSpecificSuite = useCallback(
    async (suiteId: string) => {
      try {
        setIsLoading(true);
        const data = await request({
          url: `/v1/suites/${suiteId}`,
          method: "GET",
        });

        setSpecificSuiteData(data);
      } catch (error) {
        console.error("Error fetching test suites:", error);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return {
    fetchSpecificSuite,
    isLoading,
    specificSuiteData,
    setSpecificSuiteData,
  };
};

export default useSpecificSuite;
