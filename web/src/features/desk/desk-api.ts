import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import type { ApiError } from "#src/api/api-error";
import { apiRequest } from "#src/api/http-client";
import type { BorrowingView } from "#src/features/circulation/circulation-api";
import { historyKeys, type DeskBorrowing } from "#src/features/history/history-api";

export type DeskQuery = { email: string } | { isbn: string };

export interface DeskResult {
  holds: DeskBorrowing[];
  loans: DeskBorrowing[];
}

export interface DeskRowActions {
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}

export interface DeskMutationHandlers {
  onSuccess: (borrowing: BorrowingView) => void;
  onError: (error: unknown) => void;
}

export const deskKeys = {
  all: ["desk"] as const,
  search: (query: DeskQuery) => ["desk", query] as const,
};

export function fetchDesk(query: DeskQuery, signal: AbortSignal): Promise<DeskResult> {
  const params = new URLSearchParams(query);
  return apiRequest<DeskResult>(`/desk/borrowings?${params.toString()}`, { signal });
}

export function useDeskSearch(query: DeskQuery): UseQueryResult<DeskResult, ApiError> {
  return useQuery<DeskResult, ApiError>({
    queryKey: deskKeys.search(query),
    queryFn: ({ signal }) => fetchDesk(query, signal),
  });
}

function useDeskMutation(action: "pickup" | "return", handlers: DeskMutationHandlers) {
  const queryClient = useQueryClient();
  return useMutation<BorrowingView, ApiError, string>({
    mutationFn: (borrowingId) =>
      apiRequest<BorrowingView>(`/borrowings/${encodeURIComponent(borrowingId)}/${action}`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
    onSuccess: handlers.onSuccess,
    onError: handlers.onError,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: deskKeys.all }),
        queryClient.invalidateQueries({ queryKey: historyKeys.all }),
      ]),
  });
}

export function useConfirmPickup(handlers: DeskMutationHandlers) {
  return useDeskMutation("pickup", handlers);
}

export function useRecordReturn(handlers: DeskMutationHandlers) {
  return useDeskMutation("return", handlers);
}
