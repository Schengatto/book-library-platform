import { useInfiniteQuery, type InfiniteData, type UseInfiniteQueryResult } from "@tanstack/react-query";
import type { ApiError } from "#src/api/api-error";
import { apiRequest } from "#src/api/http-client";
import type { ClosedWaitlistEntry, WaitlistEntry } from "#src/features/waitlist/waitlist-types";

export const BORROWING_STATUSES = ["HELD", "ON_LOAN", "RETURNED", "PURCHASED", "CANCELLED", "EXPIRED"] as const;

export type BorrowingStatus = (typeof BORROWING_STATUSES)[number];

export const BORROWING_STATUS_LABELS: Record<BorrowingStatus, string> = {
  HELD: "Held",
  ON_LOAN: "On loan",
  RETURNED: "Returned",
  PURCHASED: "Purchased",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};

export interface BorrowingView {
  id: string;
  referenceId: string;
  isbn: string;
  title: string;
  author: string;
  status: BorrowingStatus;
  source: "ONLINE" | "WAITLIST";
  heldAt: string;
  holdExpiresAt: string;
  pickedUpAt: string | null;
  dueDate: string | null;
  closedAt: string | null;
  lateDaysPosted: number;
  lateFeesCents: number;
}

export interface DeskBorrowing extends BorrowingView {
  memberEmail: string | null;
  lateDays: number;
}

export interface BorrowingHistoryPage {
  items: BorrowingView[];
  nextCursor: string | null;
}

export interface MemberBorrowings {
  waitlist: WaitlistEntry[];
  pastWaitlist: ClosedWaitlistEntry[];
  holds: BorrowingView[];
  loans: BorrowingView[];
  history: BorrowingHistoryPage;
}

export const borrowingsKeys = {
  all: ["borrowings"] as const,
  list: ["borrowings", "list"] as const,
};

const BORROWINGS_REFRESH_INTERVAL_MS = 60_000;

export function placeHold(referenceId: string): Promise<BorrowingView> {
  return apiRequest<BorrowingView>(`/references/${encodeURIComponent(referenceId)}/holds`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function cancelHold(borrowingId: string): Promise<BorrowingView> {
  return apiRequest<BorrowingView>(`/borrowings/${encodeURIComponent(borrowingId)}/cancel`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function fetchMyBorrowings(signal: AbortSignal, cursor?: string): Promise<MemberBorrowings> {
  const query = cursor === undefined ? "" : `?cursor=${encodeURIComponent(cursor)}`;
  return apiRequest<MemberBorrowings>(`/me/borrowings${query}`, { signal });
}

export function useMyBorrowings(): UseInfiniteQueryResult<InfiniteData<MemberBorrowings, string | undefined>, ApiError> {
  return useInfiniteQuery<
    MemberBorrowings,
    ApiError,
    InfiniteData<MemberBorrowings, string | undefined>,
    typeof borrowingsKeys.list,
    string | undefined
  >({
    queryKey: borrowingsKeys.list,
    queryFn: ({ pageParam, signal }) => fetchMyBorrowings(signal, pageParam),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.history.nextCursor ?? undefined,
    refetchInterval: BORROWINGS_REFRESH_INTERVAL_MS,
  });
}
