/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback } from "react";
import {
  UsageTimeSaved,
  UsageEvaluationsFlagged,
  UsageNumericalCounts,
  UsageLanguage,
} from "../utils/typesInterface";
import { useApi } from "./useApi";

const useUsage = () => {
  const { request } = useApi();

  const [usageTimeSavedData, setUsageTimeSavedData] = useState<UsageTimeSaved | null>(null);
  const [isUsageTimeSavedLoading, setIsUsageTimeSavedLoading] = useState<boolean>(false);

  const [usageEvaluationsFlaggedData, setUsageEvaluationsFlaggedData] = useState<UsageEvaluationsFlagged | null>(null);
  const [isUsageEvaluationsFlaggedLoading, setIsUsageEvaluationsFlaggedLoading] = useState<boolean>(false);

  const [usageNumericalCountsData, setUsageNumericalCountsData] = useState<UsageNumericalCounts | null>(null);
  const [isUsageNumericalCountsLoading, setIsUsageNumericalCountsLoading] = useState<boolean>(false);

  const [usageLanguageData, setUsageLanguageData] = useState<UsageLanguage | null>(null);
  const [isUsageLanguageLoading, setIsUsageLanguageLoading] = useState<boolean>(false);

  const fetchUsageTimeSaved = useCallback(async () => {
    try {
      setIsUsageTimeSavedLoading(true);

      let isCached = false;

      // first get cached data
      try {
        const cachedData = await request({
          url: `/v1/analytics/usage/time_saved/cached`,
          method: "GET",
        });
        if (cachedData) {
          setUsageTimeSavedData(cachedData);
          setIsUsageTimeSavedLoading(false);
          isCached = true;
        }
      } catch (error: unknown) {
        // ignore errors from cached data
        console.error({ error });
      }

      // then get fresh data
      const data = await request(
        {
          url: `/v1/analytics/usage/time_saved`,
          method: "GET",
        },
        { ignore503: isCached }
      );
      setUsageTimeSavedData(data);
    } catch (error: unknown) {
      console.error({ error });
    } finally {
      setIsUsageTimeSavedLoading(false);
    }
  }, []);

  const fetchUsageEvaluationsFlagged = useCallback(async () => {
    try {
      setIsUsageEvaluationsFlaggedLoading(true);

      let isCached = false;

      // first get cached data
      try {
        const cachedData = await request({
          url: `/v1/analytics/usage/evaluations_flagged/cached`,
          method: "GET",
        });
        if (cachedData) {
          setUsageEvaluationsFlaggedData(cachedData);
          setIsUsageEvaluationsFlaggedLoading(false);
          isCached = true;
        }
      } catch (error: unknown) {
        // ignore errors from cached data
        console.error({ error });
      }

      // then get fresh data
      const data = await request(
        {
          url: `/v1/analytics/usage/evaluations_flagged`,
          method: "GET",
        },
        { ignore503: isCached }
      );
      setUsageEvaluationsFlaggedData(data);
    } catch (error: unknown) {
      console.error({ error });
    } finally {
      setIsUsageEvaluationsFlaggedLoading(false);
    }
  }, []);

  const fetchUsageNumericalCounts = useCallback(async () => {
    try {
      setIsUsageNumericalCountsLoading(true);

      let isCached = false;

      // first get cached data
      try {
        const cachedData = await request({
          url: `/v1/analytics/usage/numerical_counts/cached`,
          method: "GET",
        });
        if (cachedData) {
          setUsageNumericalCountsData(cachedData);
          setIsUsageNumericalCountsLoading(false);
          isCached = true;
        }
      } catch (error: unknown) {
        // ignore errors from cached data
        console.error({ error });
      }

      // then get fresh data
      const data = await request(
        {
          url: `/v1/analytics/usage/numerical_counts`,
          method: "GET",
        },
        { ignore503: isCached }
      );
      setUsageNumericalCountsData(data);
    } catch (error: unknown) {
      console.error({ error });
    } finally {
      setIsUsageNumericalCountsLoading(false);
    }
  }, []);

  const fetchUsageLanguage = useCallback(async () => {
    try {
      setIsUsageLanguageLoading(true);

      let isCached = false;

      // first get cached data
      try {
        const cachedData = await request({
          url: `/v1/analytics/usage/language/cached`,
          method: "GET",
        });
        if (cachedData) {
          setUsageLanguageData(cachedData);
          setIsUsageLanguageLoading(false);
          isCached = true;
        }
      } catch (error: unknown) {
        // ignore errors from cached data
        console.error({ error });
      }

      // then get fresh data
      const data = await request(
        {
          url: `/v1/analytics/usage/language`,
          method: "GET",
        },
        { ignore503: isCached }
      );
      setUsageLanguageData(data);
    } catch (error: unknown) {
      console.error({ error });
    } finally {
      setIsUsageLanguageLoading(false);
    }
  }, []);

  return {
    usageTimeSavedData,
    setUsageTimeSavedData,
    usageLanguageData,
    setUsageLanguageData,
    fetchUsageLanguage,
    isUsageLanguageLoading,
    fetchUsageTimeSaved,
    isUsageTimeSavedLoading,
    usageEvaluationsFlaggedData,
    setUsageEvaluationsFlaggedData,
    fetchUsageEvaluationsFlagged,
    isUsageEvaluationsFlaggedLoading,
    usageNumericalCountsData,
    setUsageNumericalCountsData,
    fetchUsageNumericalCounts,
    isUsageNumericalCountsLoading,
  };
};

export default useUsage;
