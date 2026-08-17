/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { BotType, GlobalStateType } from "../utils/typesInterface";
import { GlobalStateContext } from "../globalState";

const useAddBot = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { addBotRow } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const addBot = useCallback(
    async (name: string, description: string, interaction_type: string, designation: string) => {
      try {
        let payload = {
          name,
          organization_id: "system",
          description: description !== "" ? description : null,
          generate_placeholder_children: true, // Generate placeholder suite and environment
          interaction_type,
          designation,
        };
        const data = await request({
          url: `/v1/bots`,
          method: "POST",
          data: payload,
        });

        addBotRow(data);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
      }
    },
    []
  );

  return { addBot, isLoading };
};

export default useAddBot;
