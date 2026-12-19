import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "#src/api/api-error";

// Retries of a failed query; client errors (4xx) never retry.
const MAX_RETRIES = 3;

function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: shouldRetry } } });
}
