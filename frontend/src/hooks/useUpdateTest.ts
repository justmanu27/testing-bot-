/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";
import { EditTestData, GlobalStateType, TestType } from "../utils/typesInterface";

const useUpdateTest = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { request } = useApi();
  const { updateTestdata, setIsApiLoading, testData, setTestData } = useContext(GlobalStateContext) as GlobalStateType;

  const updateTest = useCallback(
    async (testId: string, editTestData: EditTestData, testData: TestType[] | null) => {
      try {
        delete editTestData.id;
        setIsLoading(true);
        setIsApiLoading(true);

        const data = await request({
          url: `/v1/tests/${testId}`,
          method: "PATCH",
          data: editTestData,
        });

        updateTestdata(data, testData);
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
        setIsApiLoading(false);
      }
    },
    []
  );

  const updateTestVariantCount = useCallback(
    async (testId: string) => {
      try {
        const data = await request({
          url: `/v1/tests/${testId}`,
          method: "PATCH",
          data: { use_default_variant_count: false },
        });
        // update testData
        const updatedTestData = testData?.map((test) =>
          test.id === testId ? { ...test, use_default_variant_count: false } : test
        );
        if (updatedTestData) setTestData(updatedTestData);
      } catch (error: unknown) {
        console.error({ error });
      }
    },
    []
  );

  return { updateTest, updateTestVariantCount, isLoading };
};

export default useUpdateTest;
