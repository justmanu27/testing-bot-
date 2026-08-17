/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { BotType, GlobalStateType } from "../utils/typesInterface";
import { GlobalStateContext } from "../globalState";

const useTransferBot = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { addBotRow } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const transferBot = useCallback(
    async (botId: string, botLists: BotType[]) => {
      try {
        let payload = {
          id: botId,
          organization_id: "system",
        };
        const data = await request({
          url: `/v1/bots/transfer`,
          method: "POST",
          data: payload,
        });

        addBotRow(data, botLists);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
      }
    },
    []
  );

  return { transferBot, isLoading };
};

export default useTransferBot;
