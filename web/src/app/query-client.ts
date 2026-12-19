import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "#src/api/api-error";

const MAX_QUERY_RETRIES = 3;

export interface QueryClientOptions {
  onUnauthenticated: () => void;
}

function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < MAX_QUERY_RETRIES;
}

export function createQueryClient({ onUnauthenticated }: QueryClientOptions): QueryClient {
  const reportUnauthenticated = (error: Error): void => {
    if (error instanceof ApiError && error.status === 401) {
      onUnauthenticated();
    }
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError: reportUnauthenticated }),
    mutationCache: new MutationCache({ onError: reportUnauthenticated }),
    defaultOptions: { queries: { retry: shouldRetry } },
  });
}
