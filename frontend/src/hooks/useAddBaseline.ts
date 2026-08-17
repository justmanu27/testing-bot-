/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";
import { BaselineType, EvaluationType, GlobalStateType } from "../utils/typesInterface";

const useAddBaseline = (selectedEvaluation: EvaluationType | null) => {
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const { addNewBaseline } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const addBaseline = useCallback(
    async (name: string, test_id: string, baselines: BaselineType[]) => {
      setIsLoading(true);
      try {
        const data = await request({
          url: `/v1/baselines`,
          method: "POST",
          data: {
            name: name !== "" ? name : null,
            test_id,
            evaluation_id: selectedEvaluation?.id,
          },
        });

        addNewBaseline(data, baselines);
      } catch (error: unknown) {
        setIsLoading(false);
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    [selectedEvaluation],
  );

  return { addBaseline, isLoading };
};

export default useAddBaseline;
