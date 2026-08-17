/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { BotType } from "../utils/typesInterface";

// This is only used for getting the user bots for transfer purposes, so it does
// not make any changes to the state

const useUserBots = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [userBots, setUserBots] = useState<BotType[]>([]);

  const { request } = useApi();

  const fetchUserBots = useCallback(async () => {
    try {
      const data = await request({
        url: `/v1/bots/transfer/all`,
        method: "GET",
      });
      interface OrgWithBots {
        id: string;
        name: string;
        slug: string;
        bots: BotType[];
      }
      interface UserBotsResponse {
        organization: OrgWithBots[];
        personal: BotType[];
      }
      const responseData = data as UserBotsResponse;
      const bots: (BotType & { org_id?: string; org_name?: string; org_slug?: string })[] = [];

      if (responseData) {
        responseData.organization.forEach((org: OrgWithBots) => {
          // push each org's bots
          org.bots.forEach((bot: BotType) => {
            bots.push({
              ...bot,
              org_id: org.id,
              org_name: org.name,
              org_slug: org.slug,
            });
          });
        });

        responseData.personal.forEach((bot: BotType) => {
          bots.push(bot);
        });

        setUserBots(bots);
      }
    } catch (error: unknown) {
      console.error({ error });
    } finally {
    }
  }, []);

  return { fetchUserBots, isLoading, userBots };
};

export default useUserBots;
