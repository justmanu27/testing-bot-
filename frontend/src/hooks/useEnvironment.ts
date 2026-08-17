/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { EnvironmentType, GlobalStateType } from "../utils/typesInterface";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";

// Assuming request is a utility function you've created to make HTTP requests
// Make sure to type it accordingly

const useEnvironment = (
  setSelectedEnvironment: React.Dispatch<React.SetStateAction<EnvironmentType | null>>,
  setEnvironmentId?: string | null,
) => {
  const { setEnvironmentLists, selectedEnvironment, organizationId, userId, updateEnvironmentRow } = useContext(
    GlobalStateContext,
  ) as GlobalStateType;
  const [error, setError] = useState<Error | null>(null);
  const { request } = useApi();
  const [isEnvironmentsLoading, setIsEnvironmentsLoading] = useState<boolean>(false);
  const [isAuthReplayLoading, setIsAuthReplayLoading] = useState<boolean>(false);

  const fetchEnvironment = useCallback(
    async (userBot: string | null) => {
      if (!userId) {
        return;
      }

      try {
        setIsEnvironmentsLoading(true);

        const data = await request({
          url: `/v1/bots/${userBot}/environments`,
          method: "GET",
        });

        const selectDataItems: EnvironmentType[] =
          data?.data?.map(
            ({
              id,
              name,
              status,
              url,
              auth_url,
              has_auth_replay,
              interaction_type,
              phone_number,
            }: EnvironmentType) => ({
              id,
              name,
              status,
              url,
              auth_url,
              has_auth_replay,
              interaction_type,
              phone_number,
            }),
          ) || [];
        setEnvironmentLists(selectDataItems);

        // if setEnvironmentId is provided, set the selected environment to the environment with the matching id
        if (setEnvironmentId && !selectedEnvironment) {
          setSelectedEnvironment(
            selectDataItems.find((environment) => environment.id === setEnvironmentId) || selectDataItems[0] || null,
          );
        } else if (selectDataItems.find((environment) => environment.id === selectedEnvironment?.id)) {
          // otherwise we try to match it with an already selected option
          setSelectedEnvironment(
            selectDataItems.find((environment) => environment.id === selectedEnvironment?.id) || null,
          );
        } else {
          // finally, we try to match it with local storage
          const selectedEnvironmentId = localStorage.getItem("selectedEnvironmentId");
          const matchingEnvironment = selectedEnvironmentId
            ? selectDataItems.find((environment) => environment.id === selectedEnvironmentId)
            : null;

          // and backup is just the first option
          if (matchingEnvironment) {
            setSelectedEnvironment(matchingEnvironment);
          } else {
            setSelectedEnvironment(selectDataItems[0] || null);
          }
        }
      } catch (error: unknown) {
        setIsEnvironmentsLoading(false);
        console.error({ error });
        setError(error instanceof Error ? error : new Error("Unknown error"));
      } finally {
        setIsEnvironmentsLoading(false);
      }
    },
    [organizationId, userId],
  );

  const fetchAuthReplay = useCallback(
    async (environmentId: string) => {
      try {
        setIsAuthReplayLoading(true);
        const data = await request({
          url: `/v1/environments/${environmentId}/auth_replay`,
          method: "GET",
        });
        return data;
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsAuthReplayLoading(false);
      }
    },
    [organizationId, userId],
  );

  const fetchSpecificEnvironment = useCallback(
    async (environmentId: string) => {
      const data = await request({
        url: `/v1/environments/${environmentId}`,
        method: "GET",
      });

      // update the suite in the suite lists with the new data
      updateEnvironmentRow(data);

      return data;
    },
    [organizationId, userId],
  );

  return {
    fetchEnvironment,
    fetchSpecificEnvironment,
    fetchAuthReplay,
    isAuthReplayLoading,
    error,
    isEnvironmentsLoading,
  };
};

export default useEnvironment;
