/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { GlobalStateType, SuiteType } from "../utils/typesInterface";
import { GlobalStateContext } from "../globalState";

const useDuplicateSuite = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { copySuite, setIsApiLoading, setLoaderMessage } = useContext(GlobalStateContext) as GlobalStateType;
  const { request } = useApi();

  const duplicateSuite = useCallback(
    async (suiteId: string, name?: string, description?: string) => {
      setIsLoading(true);
      setIsApiLoading(true);
      setLoaderMessage("Duplicating Suite...");
      try {
        const data = await request({
          url: `/v1/suites/${suiteId}/copy`,
          method: "POST",
          data: {
            name: name,
            description: description,
          },
        });
        copySuite(data);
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

  return { duplicateSuite, isLoading };
};

export default useDuplicateSuite;
