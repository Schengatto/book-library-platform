import { useInfiniteQuery, type InfiniteData, type UseInfiniteQueryResult } from "@tanstack/react-query";
import type { ApiError } from "#src/api/api-error";
import { apiRequest } from "#src/api/http-client";
import type { BorrowingStatus, BorrowingView } from "#src/features/circulation/circulation-api";

export interface DeskBorrowing extends BorrowingView {
  memberEmail: string | null;
}

export interface HistoryPage {
  items: DeskBorrowing[];
  nextCursor: string | null;
}

export interface HistoryFilters {
  email: string;
  isbn: string;
  status: BorrowingStatus | "";
}

export const EMPTY_HISTORY_FILTERS: HistoryFilters = { email: "", isbn: "", status: "" };

export const historyKeys = {
  all: ["history"] as const,
  list: (filters: HistoryFilters) => ["history", filters] as const,
};

function historyQueryString(filters: HistoryFilters, cursor: string | undefined): string {
  const params = new URLSearchParams();
  const email = filters.email.trim();
  const isbn = filters.isbn.trim();
  if (email !== "") {
    params.set("email", email);
  }
  if (isbn !== "") {
    params.set("isbn", isbn);
  }
  if (filters.status !== "") {
    params.set("status", filters.status);
  }
  if (cursor !== undefined) {
    params.set("cursor", cursor);
  }
  const query = params.toString();
  return query === "" ? "" : `?${query}`;
}

export function fetchHistory(filters: HistoryFilters, signal: AbortSignal, cursor?: string): Promise<HistoryPage> {
  return apiRequest<HistoryPage>(`/borrowings${historyQueryString(filters, cursor)}`, { signal });
}

export function flattenHistory(pages: HistoryPage[]): DeskBorrowing[] {
  const itemsById = new Map<string, DeskBorrowing>();
  for (const item of pages.flatMap((page) => page.items)) {
    if (!itemsById.has(item.id)) {
      itemsById.set(item.id, item);
    }
  }
  return [...itemsById.values()];
}

export function useHistory(
  filters: HistoryFilters,
): UseInfiniteQueryResult<InfiniteData<HistoryPage, string | undefined>, ApiError> {
  return useInfiniteQuery<
    HistoryPage,
    ApiError,
    InfiniteData<HistoryPage, string | undefined>,
    ReturnType<typeof historyKeys.list>,
    string | undefined
  >({
    queryKey: historyKeys.list(filters),
    queryFn: ({ pageParam, signal }) => fetchHistory(filters, signal, pageParam),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}
