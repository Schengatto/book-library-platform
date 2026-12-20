import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseMutationResult,
} from "@tanstack/react-query";
import type { ApiError } from "./api-error";
import { ME_QUERY_KEY } from "./auth";
import { apiRequest } from "./http-client";

export type WalletTransactionType = "TOP_UP" | "HOLD_FEE" | "HOLD_FEE_REFUND" | "ACCOUNT_CLOSURE";

export interface TransactionLine {
  kind: "TRANSACTION";
  id: string;
  type: WalletTransactionType;
  amountCents: number;
  cause: { kind: "PAYMENT" | "BORROWING" | "USER"; id: string };
  title: string | null;
  createdAt: string;
}

export interface LateFeeGroupLine {
  kind: "LATE_FEES";
  borrowingId: string;
  title: string | null;
  days: number;
  totalCents: number;
  lastAt: string;
}

export type WalletLine = TransactionLine | LateFeeGroupLine;

export interface WalletPage {
  balanceCents: number;
  lines: WalletLine[];
  nextCursor: string | null;
}

export interface LateFeeRow {
  id: string;
  amountCents: number;
  day: string | undefined;
  createdAt: string;
}

export interface LateFeeRowsPage {
  rows: LateFeeRow[];
  nextCursor: string | null;
}

interface PendingTopUp {
  paymentId: string;
}

export const walletKeys = {
  all: ["wallet"] as const,
  lines: ["wallet", "lines"] as const,
  lateFees: (borrowingId: string) => ["wallet", "late-fees", borrowingId] as const,
};

const BORROWINGS_KEY = ["borrowings"] as const;

function pageQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) {
      search.set(name, value);
    }
  }
  const query = search.toString();
  return query === "" ? "" : `?${query}`;
}

export function useWallet(): UseInfiniteQueryResult<InfiniteData<WalletPage, string | undefined>, ApiError> {
  return useInfiniteQuery<WalletPage, ApiError, InfiniteData<WalletPage, string | undefined>, readonly string[], string | undefined>({
    queryKey: walletKeys.lines,
    queryFn: ({ pageParam, signal }) => apiRequest<WalletPage>(`/me/wallet${pageQuery({ cursor: pageParam })}`, { signal }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

export function useLateFeeRows(
  borrowingId: string,
  enabled: boolean,
): UseInfiniteQueryResult<InfiniteData<LateFeeRowsPage, string | undefined>, ApiError> {
  return useInfiniteQuery<LateFeeRowsPage, ApiError, InfiniteData<LateFeeRowsPage, string | undefined>, readonly string[], string | undefined>({
    queryKey: walletKeys.lateFees(borrowingId),
    queryFn: ({ pageParam, signal }) =>
      apiRequest<LateFeeRowsPage>(`/me/wallet${pageQuery({ lateFeesOf: borrowingId, cursor: pageParam })}`, { signal }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
  });
}

async function payTopUp(amountCents: number): Promise<undefined> {
  const pending = await apiRequest<PendingTopUp>("/me/wallet/top-ups", {
    method: "POST",
    body: JSON.stringify({ amountCents }),
  });
  await apiRequest<unknown>(`/mock-provider/pay/${encodeURIComponent(pending.paymentId)}`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function useTopUp(): UseMutationResult<undefined, ApiError, number> {
  const queryClient = useQueryClient();
  return useMutation<undefined, ApiError, number>({
    mutationFn: payTopUp,
    onSettled: () =>
      Promise.all(
        [walletKeys.all, ME_QUERY_KEY, BORROWINGS_KEY].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });
}
