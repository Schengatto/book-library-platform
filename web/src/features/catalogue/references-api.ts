import { apiRequest } from "#src/api/http-client";
import type { BorrowingStatus } from "#src/features/circulation/circulation-api";
import type { MyWaitlist } from "#src/features/waitlist/waitlist-types";
import { normaliseFilters, writeFilters, type SearchFilters } from "./search-filters";

export interface SearchItem {
  id: string;
  isbn: string;
  title: string;
  author: string;
  year: number | null;
  copies: number;
  freeCopies: number;
}

export interface SearchPage {
  items: SearchItem[];
  nextCursor: string | null;
}

export interface MyBorrowing {
  id: string;
  status: BorrowingStatus;
  holdExpiresAt: string;
  dueDate: string | null;
}

export interface ReferenceDetail extends SearchItem {
  publisher: string | null;
  retailPriceCents: number;
  committed: number;
  myBorrowing: MyBorrowing | null;
  myWaitlist: MyWaitlist | null;
}

export const referencesKeys = {
  all: ["references"] as const,
  searches: ["references", "search"] as const,
  search: (filters: SearchFilters) => ["references", "search", normaliseFilters(filters)] as const,
  detail: (id: string) => ["references", "detail", id] as const,
  latest: ["references", "search", "latest"] as const,
};

function buildSearchPath(filters: SearchFilters, cursor: string | null): string {
  const params = writeFilters(filters);
  if (cursor !== null) {
    params.set("cursor", cursor);
  }
  return `/references?${params.toString()}`;
}

export function searchReferences(filters: SearchFilters, cursor: string | null, signal: AbortSignal): Promise<SearchPage> {
  return apiRequest<SearchPage>(buildSearchPath(filters, cursor), { signal });
}

export function fetchLatestPublications(signal: AbortSignal): Promise<{ items: SearchItem[] }> {
  return apiRequest<{ items: SearchItem[] }>("/references/latest-publications", { signal });
}

export function fetchReference(id: string, signal: AbortSignal): Promise<ReferenceDetail> {
  return apiRequest<ReferenceDetail>(`/references/${encodeURIComponent(id)}`, { signal });
}
