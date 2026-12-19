import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router";
import { flattenUniqueById } from "./flatten-unique";
import type { SearchItem } from "./references-api";
import { ResultRow, SearchError, SearchMessage } from "./SearchResults";
import { SearchForm } from "./SearchForm";
import { hasActiveFilters, readFilters, writeFilters } from "./search-filters";
import { useDebouncedValue } from "./use-debounced-value";
import { useReferenceSearch } from "./use-reference-search";

interface ReferenceSearchProps {
  renderRowActions?: (item: SearchItem) => ReactNode;
}

export function ReferenceSearch({ renderRowActions }: ReferenceSearchProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const resultsSearch = useLocation().search;
  const [draftFilters, setDraftFilters] = useState(() => readFilters(searchParams));
  const filters = useDebouncedValue(draftFilters);
  const search = useReferenceSearch(filters);

  useEffect(() => {
    const written = writeFilters(filters);
    if (written.toString() !== searchParams.toString()) {
      setSearchParams(written, { replace: true });
    }
  }, [filters, searchParams, setSearchParams]);

  const isSearching = hasActiveFilters(filters);
  const items = isSearching ? flattenUniqueById(search.data?.pages ?? []) : [];

  return (
    <div className="space-y-4">
      <SearchForm filters={draftFilters} onChange={setDraftFilters} />
      {!isSearching && <SearchMessage>Type a title, an author or a year to search the catalogue.</SearchMessage>}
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
        <ul className={search.isPlaceholderData ? "opacity-50" : undefined}>
          {items.map((item) => (
            <ResultRow key={item.id} item={item} resultsSearch={resultsSearch} actions={renderRowActions?.(item)} />
          ))}
        </ul>
      )}
      {isSearching && search.hasNextPage && (
        <button
          type="button"
          disabled={search.isFetchingNextPage}
          className="rounded border border-gray-300 px-4 py-2 disabled:opacity-50"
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
