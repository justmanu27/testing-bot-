/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback, useContext } from "react";
import { GlobalStateType, VariantType, ReplayJson } from "../utils/typesInterface";
import { useApi } from "./useApi";
import { GlobalStateContext } from "../globalState";

const useVariants = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  const { setTestData, testData } = useContext(GlobalStateContext) as GlobalStateType;

  const { request } = useApi();

  const fetchVariantsForTest = useCallback(
    async (test_id: string) => {
      setIsLoading(true);
      try {
        const data = await request({
          url: `/v1/tests/${test_id}/variants`,
          method: "GET",
        });
        // update testData, find test with test_id and update its variants
        if (!data?.data) return;
        const updatedTestData = testData?.map((test) =>
          test.id === test_id ? { ...test, variants: data?.data } : test
        );
        if (updatedTestData) setTestData(updatedTestData);

        // return variants (sorted by created_at oldest first)
        const result = data?.data?.sort((a: VariantType, b: VariantType) => {
          const timeComparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          return timeComparison === 0 ? (a.id < b.id ? -1 : 1) : timeComparison;
        });
        return result;
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const createVariants = useCallback(
    async (test_id: string, customizationText: string, language: string, numberOfVariants: number) => {
      setIsLoading(true);
      let customization: string | null = null;

      if (customizationText && customizationText.length > 0) {
        customization = customizationText;
      }

      try {
        const variant = await request({
          url: `/v1/variants`,
          method: "POST",
          data: {
            test_id,
            customization,
            language,
            count: numberOfVariants,
          },
        });
        if (numberOfVariants == 1) {
          return [variant];
        }
        const variants = await request({
          url: `/v1/tests/${test_id}/variants`,
          method: "GET",
        });
        return variants?.data;
      } catch (error: unknown) {
        console.error({ error });
        return [];
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const updateVariant = useCallback(
    async (variant_id: string, replay_json: ReplayJson) => {
      setIsLoading(true);
      try {
        const data = await request({
          url: `/v1/variants/${variant_id}`,
          method: "PATCH",
          data: { replay_json },
        });
        return data;
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const deleteVariant = useCallback(
    async (variant_id: string) => {
      setIsLoading(true);
      try {
        const data = await request({
          url: `/v1/variants/${variant_id}`,
          method: "DELETE",
        });
        return data?.data;
      } catch (error: unknown) {
        console.error({ error });
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return { fetchVariantsForTest, updateVariant, deleteVariant, createVariants, error, isLoading };
};

export default useVariants;
