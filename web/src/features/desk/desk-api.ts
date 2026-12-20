import { useMutation, useQuery, useQueryClient, type QueryKey, type UseQueryResult } from "@tanstack/react-query";
import type { ApiError } from "#src/api/api-error";
import { apiRequest } from "#src/api/http-client";
import { referencesKeys } from "#src/features/catalogue/references-api";
import type { BorrowingView, DeskBorrowing } from "#src/features/circulation/circulation-api";
import { historyKeys } from "#src/features/history/history-api";

export type DeskQuery = { email: string } | { isbn: string };

export interface DeskResult {
  holds: DeskBorrowing[];
  loans: DeskBorrowing[];
}

export interface DeskRowActions {
  onNotice: (message: string) => void;
  onError: (title: string, message: string) => void;
}

export interface DeskMutationHandlers {
  onSuccess: (borrowing: BorrowingView) => void;
  onError: (error: unknown) => void;
}

type DeskMutationTarget = Pick<BorrowingView, "id" | "referenceId">;

const DESK_REFRESH_INTERVAL_MS = 60_000;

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
    refetchInterval: DESK_REFRESH_INTERVAL_MS,
  });
}

function useDeskMutation(
  action: "pickup" | "return",
  handlers: DeskMutationHandlers,
  extraKeys: (target: DeskMutationTarget) => QueryKey[],
) {
  const queryClient = useQueryClient();
  return useMutation<BorrowingView, ApiError, DeskMutationTarget>({
    mutationFn: ({ id }) =>
      apiRequest<BorrowingView>(`/borrowings/${encodeURIComponent(id)}/${action}`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
    onSuccess: handlers.onSuccess,
    onError: handlers.onError,
    onSettled: (_result, _error, target) =>
      Promise.all(
        [deskKeys.all, historyKeys.all, ...extraKeys(target)].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

export function useConfirmPickup(handlers: DeskMutationHandlers) {
  return useDeskMutation("pickup", handlers, () => []);
}

export function useRecordReturn(handlers: DeskMutationHandlers) {
  return useDeskMutation("return", handlers, ({ referenceId }) => [
    referencesKeys.detail(referenceId),
    referencesKeys.searches,
  ]);
}
