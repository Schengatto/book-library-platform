import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { apiRequest } from "./http-client";
import type { ApiError } from "./api-error";

export interface HealthResponse {
  status: "ok";
}

export function useHealth(): UseQueryResult<HealthResponse, ApiError> {
  return useQuery<HealthResponse, ApiError>({
    queryKey: ["health"],
    queryFn: () => apiRequest<HealthResponse>("/health"),
  });
}
