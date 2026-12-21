import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router";
import { secondaryButton } from "#src/components/ui-classes";
import { flattenUniqueById } from "./flatten-unique";
import type { SearchItem } from "./references-api";
import { ResultRow, SearchError, SearchMessage, resultList } from "./SearchResults";
import { SearchForm } from "./SearchForm";
import {
  hasActiveFilters,
  isSearchable,
  isYearRangeReversed,
  readFilters,
  writeFilters,
  type SearchFilters,
} from "./search-filters";
import { useDebouncedValue } from "./use-debounced-value";
import { useReferenceSearch } from "./use-reference-search";

interface ReferenceSearchProps {
  renderRowActions?: (item: SearchItem) => ReactNode;
}

export function ReferenceSearch({ renderRowActions }: ReferenceSearchProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pathname, search: locationSearch } = useLocation();
  const resultsPath = `${pathname}${locationSearch}`;
  const urlFilters = useMemo(() => readFilters(searchParams), [searchParams]);
  const [draftFilters, setDraftFilters] = useState(urlFilters);
  const debouncedDraft = useDebouncedValue(draftFilters);
  const lastKnownQuery = useRef(searchParams.toString());
  const lastHandledDraft = useRef(debouncedDraft);
  const search = useReferenceSearch(urlFilters);

  useEffect(() => {
    const currentQuery = searchParams.toString();
    if (currentQuery === lastKnownQuery.current) {
      return;
    }
    lastKnownQuery.current = currentQuery;
    setDraftFilters(urlFilters);
  }, [searchParams, urlFilters]);

  const applyFilters = useCallback(
    (filters: SearchFilters) => {
      const written = writeFilters(filters);
      if (written.toString() === lastKnownQuery.current) {
        return;
      }
      lastKnownQuery.current = written.toString();
      setSearchParams(written, { replace: true });
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (lastHandledDraft.current === debouncedDraft) {
      return;
    }
    lastHandledDraft.current = debouncedDraft;
    applyFilters(debouncedDraft);
  }, [debouncedDraft, applyFilters]);

  const isSearching = isSearchable(urlFilters);
  const isRangeReversed = isYearRangeReversed(urlFilters);
  const items = isSearching ? flattenUniqueById(search.data?.pages ?? []) : [];

  return (
    <div className="space-y-4">
      <SearchForm filters={draftFilters} onChange={setDraftFilters} />
      {!hasActiveFilters(urlFilters) && <SearchMessage>Type a title, an author or a year to search the catalogue.</SearchMessage>}
      {isRangeReversed && <SearchMessage>The first year must not be after the last year.</SearchMessage>}
      {isSearching && search.isPending && <SearchMessage>Searching</SearchMessage>}
      {search.isError && (
        <SearchError
          error={search.error}
          onRetry={() => {
            void search.refetch();
          }}
        />
      )}
      {isSearching && search.isSuccess && items.length === 0 && <SearchMessage>No results</SearchMessage>}
      {items.length > 0 && (
        <ul className={`${resultList} ${search.isPlaceholderData ? "opacity-50" : ""}`}>
          {items.map((item) => (
            <ResultRow key={item.id} item={item} resultsPath={resultsPath} actions={renderRowActions?.(item)} />
          ))}
        </ul>
      )}
      {isSearching && search.hasNextPage && (
        <button
          type="button"
          disabled={search.isFetchingNextPage}
          className={secondaryButton}
          onClick={() => {
            void search.fetchNextPage();
          }}
        >
          Load more
        </button>
      )}
    </div>
  );
}
