export const PAGE_SIZE = 20;
// One row beyond the page tells whether a next page exists.
export const QUERY_LIMIT = PAGE_SIZE + 1;
// Query budget; past it the API answers REFINE_SEARCH.
export const MAX_QUERY_TIME_MS = 2000;

export interface SearchFilters {
  title?: string | undefined;
  author?: string | undefined;
  yearFrom?: number | undefined;
  yearTo?: number | undefined;
}

export type SearchCursor = { k: string } | { y: number; k: string };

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

export interface CatalogueSearch {
  search(filters: SearchFilters, cursor: SearchCursor | null): Promise<SearchPage>;
}

export interface SearchQueryPlan {
  filter: Record<string, unknown>;
  hint: Record<string, 1>;
  sort: Record<string, 1>;
  limit: number;
}
