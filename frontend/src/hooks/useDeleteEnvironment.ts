/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { EnvironmentType, GlobalStateType, SuiteType } from "../utils/typesInterface";
import { GlobalStateContext } from "../globalState";

const useDeleteEnvironment = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const { deleteEnvironmentRow } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const deleteEnvironment = useCallback(
    async (environmentId: string) => {
      try {
        const data = await request({
          url: `/v1/environments/${environmentId}`,
          method: "DELETE",
        });
        deleteEnvironmentRow(environmentId);
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  return { deleteEnvironment, isLoading };
};

export default useDeleteEnvironment;
