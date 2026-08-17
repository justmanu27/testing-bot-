/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
import { useState, useCallback } from "react";
import { useApi } from "./useApi";
import { FrameworkType, ListFeedbackType } from "@/utils/typesInterface";

const useFramework = () => {
  const [isFrameworkLoading, setIsFrameworkLoading] = useState<boolean>(false);
  const [isFeedbackLoading, setIsFeedbackLoading] = useState<boolean>(false);
  const [error, setError] = useState<boolean>(false);
  const { request } = useApi();

  const [frameworkData, setFrameworkData] = useState<FrameworkType>({
    id: "",
    active: false,
    content: "",
    created_at: "",
    created_by: "",
    last_updated_at: "",
    last_updated_by: "",
    suite_id: "",
    steps: [],
  });
  const [feedbackData, setFeedbackData] = useState<ListFeedbackType>({ data: [] });

  const fetchFramework = useCallback(
    async (suiteId: string) => {
      try {
        setIsFrameworkLoading(true);
        const data = await request({
          url: `/v1/suites/${suiteId}/framework`,
          method: "GET",
        });

        setFrameworkData(data);
      } catch (error) {
        console.error("Error fetching test suites:", error);
      } finally {
        setIsFrameworkLoading(false);
      }
    },
    []
  );

  const fetchFeedback = useCallback(
    async (suiteId: string) => {
      try {
        setIsFeedbackLoading(true);
        const data = await request({
          url: `/v1/suites/${suiteId}/feedback`,
          method: "GET",
        });
        setFeedbackData(data);
        return data;
      } catch (error) {
        console.error("Error fetching feedback:", error);
      } finally {
        setIsFeedbackLoading(false);
      }
    },
    []
  );

  const createFeedback = useCallback(
    async (
      suiteId: string,
      user_comment: string,
      reEvaluateOption?: "single" | "test_run" | "suite_run",
      evaluationId?: string
    ) => {
      try {
        const data = await request(
          {
            url: `/v1/suites/${suiteId}/feedback`,
            method: "POST",
            data: {
              user_comment,
              re_evaluate_option: reEvaluateOption,
              evaluation_id: evaluationId,
            },
          },
          { ignore503: true }
        );
        setFeedbackData({ ...feedbackData, data: [...feedbackData.data, data] });
      } catch (error) {
        console.error("Error creating feedback:", error);
      }
    },
    []
  );

  const updateFeedback = useCallback(
    async (suiteId: string, feedbackId: string, user_comment: string) => {
      try {
        const data = await request({
          url: `/v1/suites/${suiteId}/feedback/${feedbackId}`,
          method: "PATCH",
          data: {
            user_comment,
          },
        });
        setFeedbackData({
          ...feedbackData,
          data: feedbackData.data.map((feedback) => (feedback.id === feedbackId ? data : feedback)),
        });
      } catch (error) {
        console.error("Error updating feedback:", error);
      }
    },
    []
  );

  const deleteFeedback = useCallback(
    async (suiteId: string, feedbackId: string) => {
      try {
        await request({
          url: `/v1/suites/${suiteId}/feedback/${feedbackId}`,
          method: "DELETE",
        });
        setFeedbackData({
          ...feedbackData,
          data: feedbackData.data.filter((feedback) => feedback.id !== feedbackId),
        });
      } catch (error) {
        console.error("Error deleting feedback:", error);
      }
    },
    []
  );

  const regenerateFramework = useCallback(
    async (suiteId: string) => {
      try {
        await request(
          {
            url: `/v1/suites/${suiteId}/framework/regenerate`,
            method: "POST",
          },
          { ignore503: true }
        );
      } catch (error) {
        console.error("Error regenerating framework:", error);
      }
    },
    []
  );

  return {
    fetchFramework,
    isFrameworkLoading,
    frameworkData,
    setFrameworkData,
    fetchFeedback,
    isFeedbackLoading,
    feedbackData,
    setFeedbackData,
    createFeedback,
    updateFeedback,
    deleteFeedback,
    regenerateFramework,
  };
};

export default useFramework;
