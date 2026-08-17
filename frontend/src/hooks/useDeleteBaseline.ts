/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";

const useDeleteBaseline = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const { request } = useApi();

  const deleteBaseline = useCallback(
    async (baselineId: string) => {
      try {
        await request({
          url: `/v1/baselines/${baselineId}`,
          method: "DELETE",
        });
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  return { deleteBaseline, isLoading };
};

export default useDeleteBaseline;
