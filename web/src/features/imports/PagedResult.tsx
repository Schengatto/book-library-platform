import type { UseInfiniteQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { ApiError } from "#src/api/api-error";
import { formErrorMessage } from "#src/components/form-error-message";
import { secondaryButton } from "#src/components/ui-classes";
import { flattenPages, type CursorPages } from "./imports-api";

interface PagedResultProps<Item extends { id: string }> {
  query: UseInfiniteQueryResult<CursorPages<Item>, ApiError>;
  emptyText: string;
  children: (items: Item[]) => ReactNode;
}

export function PagedResult<Item extends { id: string }>({ query, emptyText, children }: PagedResultProps<Item>) {
  if (query.isError && !query.data) {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-red-700">{formErrorMessage(query.error)}</p>
        <button type="button" className={secondaryButton} onClick={() => void query.refetch()}>
          Retry
        </button>
      </div>
    );
  }
  if (!query.data) {
    return (
      <p role="status" className="text-gray-500">
        Loading
      </p>
    );
  }

  const items = flattenPages(query.data.pages);

  return (
    <div className="space-y-4">
      {query.isError ? (
        <p role="alert" className="text-sm text-red-700">
          {formErrorMessage(query.error)}
        </p>
      ) : null}
      {items.length === 0 ? <p className="text-gray-600">{emptyText}</p> : children(items)}
      {query.hasNextPage ? (
        <button
          type="button"
          className={secondaryButton}
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Load more
        </button>
      ) : null}
    </div>
  );
}
