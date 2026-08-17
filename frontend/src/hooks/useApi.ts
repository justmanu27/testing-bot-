// useApi.ts
/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */

import axios, { AxiosRequestConfig, AxiosError } from "axios";
import { useState, useCallback } from "react";
import { toast } from "react-toastify";

type UseApiOptions = {
  isMultipart?: boolean;
  ignore503?: boolean;
};

export const useApi = () => {
  // State to keep track of API requests
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | AxiosError | null>(null);

  // Function to make the API request
  const request = useCallback(
    async (
      options: AxiosRequestConfig,
      { isMultipart = false, ignore503 = false }: UseApiOptions = {}
    ) => {
      setLoading(true);
      setError(null);

      let headers: Record<string, string> = {};

      if (isMultipart) {
        delete headers["Content-Type"];
      }

      const client = axios.create({
        baseURL: process.env.NEXT_PUBLIC_ROOT_API_URL,
        headers,
      });

      client.defaults.headers.common["Access-Control-Allow-Origin"] = "*";

      try {
        const response = await client(options);
        setLoading(false);
        return response.data;
      } catch (error) {
        setLoading(false);

        if (axios.isAxiosError(error)) {
          // Specifically handle API Gateway 503 timeout errors
          if (error.response?.status === 503 || error.code === "ERR_NETWORK") {
            if (!ignore503) {
              toast.info(
                "This action is taking longer than expected. We are still processing your request and changes will be reflected shortly."
              );
            }
          }

          // Handle other Axios errors
          setError(error);
        } else if (error instanceof Error) {
          setError(error);
        } else {
          setError(new Error("An unknown error occurred"));
        }

        throw error;
      }
    },
    []
  );

  return {
    loading,
    error,
    request,
  };
};
