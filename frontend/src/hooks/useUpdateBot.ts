/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";
import { BotType, GlobalStateType } from "../utils/typesInterface";

const useUpdateBot = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { request } = useApi();
  const { updateBotRow } = useContext(GlobalStateContext) as GlobalStateType;

  const updateBot = useCallback(
    async (botID: string, name: string, description: string) => {
      try {
        const data = await request({
          url: `/v1/bots/${botID}`,
          method: "PATCH",
          data: {
            name,
            description,
          },
        });

        updateBotRow(data);
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  const suspendBot = useCallback(
    async (botID: string) => {
      try {
        const data = await request({
          url: `/v1/bots/${botID}/suspend`,
          method: "POST",
        });

        updateBotRow(data);
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  const resumeBot = useCallback(
    async (botID: string) => {
      try {
        const data = await request({
          url: `/v1/bots/${botID}/resume`,
          method: "POST",
        });

        updateBotRow(data);
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  )

  return { updateBot, suspendBot, resumeBot, isLoading };
};

export default useUpdateBot;
