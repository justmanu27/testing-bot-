/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useEffect, useCallback, useContext } from "react";
import { BotType, GlobalStateType } from "../utils/typesInterface";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";

// Assuming request is a utility function you've created to make HTTP requests
// Make sure to type it accordingly

const useBots = (setSelectedBot: React.Dispatch<React.SetStateAction<BotType | null>>, setBotId?: string | null) => {
  const { setBotLists, setIsApiLoading, selectedBot, userId, organizationId } = useContext(
    GlobalStateContext,
  ) as GlobalStateType;
  const { request } = useApi();
  const [error, setError] = useState<Error | null>(null);
  const [isBotsLoading, setIsBotsLoading] = useState(false);

  const fetchBots = useCallback(async () => {
    if (!userId) {
      return;
    }
    try {
      setIsApiLoading(true);
      setIsBotsLoading(true);

      let data;
      if (organizationId) {
        data = await request({
          url: `/v1/organizations/${organizationId}/bots`,
          method: "GET",
        });
      } else {
        data = await request({
          url: `/v1/users/${userId}/bots`,
          method: "GET",
        });
      }
      const formattedData: BotType[] = data.data.map((bot: BotType) => ({
        id: bot.id,
        name: bot.name,
        description: bot.description,
        interaction_type: bot.interaction_type,
      }));
      setBotLists(formattedData);

      // if setBotId is provided, set the selected bot to the bot with the matching id
      if (setBotId && !selectedBot) {
        setSelectedBot(formattedData.find((bot) => bot.id === setBotId) || formattedData[0] || null);
      } else if (!selectedBot) {
        // otherwise, attempt to match it to local storage
        const selectedBotId = localStorage.getItem("selectedBotId");
        const matchingBot = selectedBotId ? formattedData.find((bot) => bot.id === selectedBotId) : null;

        // and backup is just the first option
        if (matchingBot) {
          setSelectedBot(matchingBot);
        } else {
          setSelectedBot(formattedData[0] || null);
        }
      }
    } catch (error: unknown) {
      setIsApiLoading(false);
      console.error({ error });
      setError(error instanceof Error ? error : new Error("Unknown error"));
    } finally {
      setIsApiLoading(false);
      setIsBotsLoading(false);
    }
  }, [organizationId, userId]);

  return { fetchBots, error, isBotsLoading };
};

export default useBots;
