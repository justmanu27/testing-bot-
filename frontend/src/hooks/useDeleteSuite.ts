/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { GlobalStateType, SuiteType } from "../utils/typesInterface";
import { GlobalStateContext } from "../globalState";

const useDeleteSuite = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const { deleteSuiteRow } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const deleteSuite = useCallback(
    async (suiteId: string) => {
      try {
        setIsLoading(true);
        const data = await request({
          url: `/v1/suites/${suiteId}`,
          method: "DELETE",
        });
        deleteSuiteRow(suiteId);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return { deleteSuite, isLoading };
};

export default useDeleteSuite;
