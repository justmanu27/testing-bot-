/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { EnvironmentType, GlobalStateType } from "../utils/typesInterface";
import { GlobalStateContext } from "../globalState";

const useUpdateEnvironment = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { request } = useApi();
  const { updateEnvironmentRow, selectedEnvironment, setSelectedEnvironment } = useContext(
    GlobalStateContext
  ) as GlobalStateType;

  const updateEnvironment = useCallback(
    async (environmentID: string, name: string, url?: string, phone_number?: string) => {
      try {
        const data = await request({
          url: `/v1/environments/${environmentID}`,
          method: "PATCH",
          data: {
            name: name,
            url: url,
            phone_number: phone_number,
          },
        });

        updateEnvironmentRow(data);
        if (selectedEnvironment?.id === environmentID) {
          setSelectedEnvironment(data);
        }
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  const updateAuthUrl = useCallback(
    async (environmentID: string, authUrl: string, environmentLists: EnvironmentType[]) => {
      try {
        const data = await request({
          url: `/v1/environments/${environmentID}`,
          method: "PATCH",
          data: {
            auth_url: authUrl,
          },
        });

        updateEnvironmentRow(data, environmentLists);
        if (selectedEnvironment?.id === environmentID) {
          setSelectedEnvironment(data);
        }
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  const suspendEnvironment = useCallback(
    async (environmentID: string) => {
      try {
        const data = await request({
          url: `/v1/environments/${environmentID}/suspend`,
          method: "POST",
        });

        updateEnvironmentRow(data);
        if (selectedEnvironment?.id === environmentID) {
          setSelectedEnvironment(data);
        }
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  const resumeEnvironment = useCallback(
    async (environmentID: string) => {
      try {
        const data = await request({
          url: `/v1/environments/${environmentID}/resume`,
          method: "POST",
        });

        updateEnvironmentRow(data);
        if (selectedEnvironment?.id === environmentID) {
          setSelectedEnvironment(data);
        }
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  return { updateEnvironment, isLoading, updateAuthUrl, suspendEnvironment, resumeEnvironment };
};

export default useUpdateEnvironment;
