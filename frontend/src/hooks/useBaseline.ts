/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import {
  BaselineType,
  Conversation,
  GlobalStateType,
  Option,
} from "../utils/typesInterface";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";

const useBaseline = () => {
  // const [baselines, setBaselines] = useState<BaselineType[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  const { setBaselines } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const fetchBaseline = useCallback(
    async (test_Id: string, setSelectedBaseline?: (baseline: Option) => void) => {
      setIsLoading(true);
      try {
        const data = await request({
          url: `/v1/tests/${test_Id}/baselines`,
          method: "GET",
        });

        setBaselines(data?.data);
        if (data?.data?.length === 1 && setSelectedBaseline) {
          setSelectedBaseline({
            name: data?.data[0]?.name,
            id: data?.data[0]?.id,
          });
        }
      } catch (error: unknown) {
        console.error({ error });
        setIsLoading(false);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const modifyBaseline = useCallback(async (baselineId: string, name: string, conversation_json: Conversation) => {
    try {
      setIsLoading(true);
      const response = await request({
        url: `/v1/baselines/${baselineId}`,
        method: "PATCH",
        data: {
          name: name,
          conversation_json: conversation_json,
        },
      });
      return response;
    } catch (error: unknown) {
      console.error({ error });
      setIsLoading(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { fetchBaseline, modifyBaseline, error, isLoading };
};

export default useBaseline;
