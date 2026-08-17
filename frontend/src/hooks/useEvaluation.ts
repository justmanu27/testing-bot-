/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useCallback, useState } from "react";
import { useApi } from "./useApi";

const useEvaluation = () => {
  const { request } = useApi();
  const [isLoading, setIsLoading] = useState(false);

  const rebaselineEvaluation = useCallback(
    async (subEvaluationId: string, replaceMethod: "replace" | "add") => {
      try {
        setIsLoading(true);
        const evaluationFeedbackData = await request(
          {
            url: `/v1/evaluations/rebaseline`,
            method: "POST",
            data: {
              sub_evaluation_id: subEvaluationId,
              replace_method: replaceMethod,
            },
          },
          { ignore503: true }
        );
        return evaluationFeedbackData;
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return { rebaselineEvaluation, isLoading };
};

export default useEvaluation;
