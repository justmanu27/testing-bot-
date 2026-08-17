/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";
import { GlobalStateType, SuiteType } from "../utils/typesInterface";

const useUpdateSuite = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { request } = useApi();
  const { updateSuiteRow, setIsApiLoading, setLoaderMessage } = useContext(GlobalStateContext) as GlobalStateType;

  const updateSuite = useCallback(
    async (suiteID: string, data: Partial<SuiteType>, isEditVariant: boolean) => {
      setIsLoading(true);
      setIsApiLoading(true);
      setLoaderMessage(isEditVariant ? "Generating Variants..." : null);
      try {
        const {
          id,
          description,
          name,
          default_success_criteria,
          default_variant_count,
          default_iteration_count,
          default_variant_language_settings,
          default_baselines_enabled,
          status,
          status_info,
          idle_timeout_seconds,
          total_timeout_seconds,
        } = await request({
          url: `/v1/suites/${suiteID}`,
          method: "PATCH",
          data,
        });
        updateSuiteRow({
          id,
          description,
          name,
          default_success_criteria,
          default_variant_count,
          default_iteration_count,
          default_variant_language_settings,
          default_baselines_enabled,
          status,
          status_info,
          idle_timeout_seconds,
          total_timeout_seconds,
        });
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
        setIsApiLoading(false);
        setLoaderMessage(null);
      }
    },
    []
  );

  return { updateSuite, isLoading };
};

export default useUpdateSuite;
