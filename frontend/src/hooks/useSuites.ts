/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { GlobalStateType, SuiteType, ListAllSuiteBaselines } from "../utils/typesInterface";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";

// Assuming request is a utility function you've created to make HTTP requests
// Make sure to type it accordingly

const useSuites = (
  setSelectedSuite: React.Dispatch<React.SetStateAction<SuiteType | null>>,
  setSuiteId?: string | null,
) => {
  const { setSuiteLists, selectedSuite, userId, organizationId, updateSuiteRow } = useContext(
    GlobalStateContext,
  ) as GlobalStateType;
  const [isSuitesLoading, setIsSuitesLoading] = useState<boolean>(false);
  const [isSuiteBaselinesLoading, setIsSuiteBaselinesLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);
  const { request } = useApi();

  const fetchSuites = useCallback(
    async (botId: string | null): Promise<void> => {
      if (!userId) {
        return;
      }

      try {
        setIsSuitesLoading(true);

        const data = await request({
          url: `/v1/bots/${botId}/suites`,
          method: "GET",
        });

        const selectDataItems: SuiteType[] =
          data?.data?.map(
            ({
              id,
              description,
              name,
              status,
              status_info,
              default_success_criteria,
              default_variant_count,
              default_iteration_count,
              default_variant_language_settings,
              default_baselines_enabled,
              idle_timeout_seconds,
              total_timeout_seconds,
            }: SuiteType) => ({
              id,
              description,
              name,
              status,
              status_info,
              default_success_criteria,
              default_variant_count,
              default_iteration_count,
              default_variant_language_settings,
              default_baselines_enabled,
              idle_timeout_seconds,
              total_timeout_seconds,
            }),
          ) || [];
        setSuiteLists(selectDataItems);

        // if setSuiteId is provided, set the selected suite to the suite with the matching id
        if (setSuiteId && !selectedSuite) {
          setSelectedSuite(selectDataItems.find((suite) => suite.id === setSuiteId) || selectDataItems[0] || null);
        } else if (selectDataItems.find((suite) => suite.id === selectedSuite?.id)) {
          // otherwise we try to match it with an already selected option
          setSelectedSuite(selectDataItems.find((suite) => suite.id === selectedSuite?.id) || null);
        } else {
          // finally, we try to match it with local storage
          const selectedSuiteId = localStorage.getItem("selectedSuiteId");
          const matchingSuite = selectedSuiteId ? selectDataItems.find((suite) => suite.id === selectedSuiteId) : null;

          // and backup is just the first option
          if (matchingSuite) {
            setSelectedSuite(matchingSuite);
          } else {
            setSelectedSuite(selectDataItems[0] || null);
          }
        }
      } catch (error: unknown) {
        setIsSuitesLoading(false);
        console.error({ error });
        setError(error instanceof Error ? error : new Error("Unknown error"));
      } finally {
        setIsSuitesLoading(false);
      }
    },
    [organizationId, userId],
  );

  const fetchSuite = useCallback(
    async (suiteId: string) => {
      const data = await request({
        url: `/v1/suites/${suiteId}`,
        method: "GET",
      });

      // update the suite in the suite lists with the new data
      updateSuiteRow(data);

      return data;
    },
    [organizationId, userId],
  );

  const fetchAllSuites = useCallback(async () => {
    try {
      setIsSuitesLoading(true);
      const data = await request({
        url: `/v1/bots/suites`,
        method: "GET",
      });
      return data;
    } catch (error: unknown) {
      console.error({ error });
      setError(error instanceof Error ? error : new Error("Unknown error"));
    } finally {
      setIsSuitesLoading(false);
    }
  }, [organizationId, userId]);

  const fetchSuiteVariantCsv = useCallback(
    async (suiteId: string) => {
      try {
        const data = await request({
          url: `/v1/suites/${suiteId}/variant_csv`,
          method: "GET",
        });
        return data;
      } catch (error: unknown) {
        console.error({ error });
        setError(error instanceof Error ? error : new Error("Unknown error"));
      }
    },
    [organizationId, userId],
  );

  const fetchAllSuiteBaselines = useCallback(
    async (suiteId: string) => {
      try {
        setIsSuiteBaselinesLoading(true);
        const data: ListAllSuiteBaselines = await request({
          url: `/v1/suites/${suiteId}/all_baselines`,
          method: "GET",
        });
        return data;
      } catch (error: unknown) {
        console.error({ error });
        setError(error instanceof Error ? error : new Error("Unknown error"));
      } finally {
        setIsSuiteBaselinesLoading(false);
      }
    },
    [organizationId, userId],
  );

  return {
    fetchSuites,
    fetchSuite,
    fetchAllSuites,
    fetchSuiteVariantCsv,
    fetchAllSuiteBaselines,
    error,
    isSuitesLoading,
    isSuiteBaselinesLoading,
  };
};

export default useSuites;
