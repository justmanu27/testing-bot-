/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";
import { GlobalStateType, AddSuiteData } from "../utils/typesInterface";
import { toast } from "react-toastify";
import useTests from "./useTests";

const useAddSuite = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { addSuiteRow, setLoaderMessage, setIsApiLoading, suiteLists, setSelectedSuite, selectedEnvironment } =
    useContext(GlobalStateContext) as GlobalStateType;
  const { fetchTests } = useTests();

  const { request } = useApi();

  const addSuite = useCallback(
    async (data: AddSuiteData) => {
      try {
        setLoaderMessage("Generating Suite...");
        setIsApiLoading(true);
        const {
          id,
          status,
          status_info,
          name,
          default_success_criteria,
          default_variant_count,
          default_iteration_count,
          default_variant_language_settings,
        } = await request({
          url: `/v1/suites`,
          method: "POST",
          data,
        });
        addSuiteRow({
          id,
          status,
          status_info,
          name,
          default_success_criteria,
          default_variant_count,
          default_iteration_count,
          default_variant_language_settings,
        });
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setLoaderMessage(null);
        setIsApiLoading(false);
      }
    },
    []
  );

  const checkGenerateSuiteEligibility = useCallback(
    async (botId: string) => {
      try {
        const response = await request({
          url: `/v1/bots/${botId}/generation/eligible`,
          method: "GET",
        });
        return response;
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  const generateSuiteFromCSV = useCallback(
    async (botId: string, suiteName: string, file: File, suiteId?: string) => {
      try {
        if (suiteId) {
          setLoaderMessage("Adding Tests to Suite...");
        } else {
          setLoaderMessage("Generating Suite from CSV...");
        }
        setIsApiLoading(true);

        const formData = new FormData();
        formData.append("file", file);
        formData.append("bot_id", botId);
        formData.append("name", suiteName);

        if (suiteId) {
          formData.append("suite_id", suiteId);
        }

        const {
          id,
          status,
          status_info,
          name,
          default_success_criteria,
          default_variant_count,
          default_iteration_count,
          default_variant_language_settings,
        } = await request(
          {
            url: `/v1/suites/csv_generate`,
            method: "POST",
            data: formData,
          },
          { isMultipart: true }
        );

        if (suiteId) {
          // set the selected suite to the one with the ID
          const suite = suiteLists.find((suite) => suite?.id === suiteId);
          if (suite && selectedEnvironment) {
            // then set the selected suite
            setSelectedSuite(suite);
            // update test data
            fetchTests(suiteId, selectedEnvironment?.id, true);
          }
        } else {
          addSuiteRow({
            id,
            status,
            status_info,
            name,
            default_success_criteria,
            default_variant_count,
            default_iteration_count,
            default_variant_language_settings,
          });
        }
      } catch (error: unknown) {
        // if response type is 403, then toast error
        const axiosError = error as { response?: { status?: number } };
        if (axiosError?.response?.status === 403) {
          toast.error("Error when generating Suite from CSV!");
        }
        console.error({ error });
      } finally {
        setLoaderMessage(null);
        setIsApiLoading(false);
      }
    },
    []
  );

  const importSuiteFromBot = useCallback(
    async (suiteId: string, targetBotId: string, includeBaselines: boolean) => {
      try {
        setLoaderMessage("Importing Suite from Bot...");
        setIsApiLoading(true);
        const {
          id,
          status,
          status_info,
          name,
          default_success_criteria,
          default_variant_count,
          default_iteration_count,
          default_variant_language_settings,
        } = await request({
          url: `/v1/suites/import`,
          method: "POST",
          data: {
            suite_id: suiteId,
            target_bot_id: targetBotId,
            include_baselines: includeBaselines,
          },
        });

        addSuiteRow({
          id,
          status,
          status_info,
          name,
          default_success_criteria,
          default_variant_count,
          default_iteration_count,
          default_variant_language_settings,
        });
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setLoaderMessage(null);
        setIsApiLoading(false);
      }
    },
    []
  );

  return { addSuite, generateSuiteFromCSV, checkGenerateSuiteEligibility, importSuiteFromBot, isLoading };
};

export default useAddSuite;
