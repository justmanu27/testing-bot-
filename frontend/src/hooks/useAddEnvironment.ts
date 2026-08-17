/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { GlobalStateType, AddEnvironmentData } from "../utils/typesInterface";
import { GlobalStateContext } from "../globalState";

const useAddEnvironment = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const { addEnvironmentRow } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const addEnvironment = useCallback(
    async (data: AddEnvironmentData) => {
      try {
        const { id, name, url, auth_url, has_auth_replay } = await request({
          url: `/v1/environments`,
          method: "POST",
          data,
        });
        addEnvironmentRow({ id, name, url, auth_url, has_auth_replay });
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  return { addEnvironment, isLoading };
};

export default useAddEnvironment;
