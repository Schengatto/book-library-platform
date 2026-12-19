import { keepPreviousData, useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";
import type { ApiError } from "#src/api/api-error";
import { referencesKeys, searchReferences, type SearchPage } from "./references-api";
import { hasActiveFilters, type SearchFilters } from "./search-filters";

type SearchKey = ReturnType<typeof referencesKeys.search>;

export function useReferenceSearch(filters: SearchFilters) {
  return useInfiniteQuery<SearchPage, ApiError, InfiniteData<SearchPage, string | null>, SearchKey, string | null>({
    queryKey: referencesKeys.search(filters),
    queryFn: ({ pageParam, signal }) => searchReferences(filters, pageParam, signal),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    placeholderData: keepPreviousData,
    enabled: hasActiveFilters(filters),
  });
}
