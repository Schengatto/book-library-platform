import type { ReactNode } from "react";
import { Link } from "react-router";
import { ApiError } from "#src/api/api-error";
import type { SearchItem } from "./references-api";

interface ResultRowProps {
  item: SearchItem;
  resultsPath: string;
  actions: ReactNode;
}

export function availabilityText(item: SearchItem): string {
  return item.freeCopies > 0 ? `${String(item.freeCopies)} of ${String(item.copies)} free` : "none free";
}

export function ResultRow({ item, resultsPath, actions }: ResultRowProps) {
  return (
    <li className="flex items-center justify-between gap-4 border-b border-gray-200 py-3">
      <div>
        <Link to={`/references/${item.id}`} state={{ resultsPath }} className="font-semibold text-blue-700 underline">
          {item.title}
        </Link>
        <p className="text-sm text-gray-600">{item.year === null ? item.author : `${item.author} - ${String(item.year)}`}</p>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-sm">{availabilityText(item)}</span>
        {actions}
      </div>
    </li>
  );
}

export function SearchMessage({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-gray-600">
      {children}
    </p>
  );
}

const INVALID_FILTERS_HINT = "Check the search filters.";

export function SearchError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  if (error instanceof ApiError && error.code === "REFINE_SEARCH") {
    return <SearchMessage>{error.message}</SearchMessage>;
  }
  if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
    return <SearchMessage>{INVALID_FILTERS_HINT}</SearchMessage>;
  }
  return (
    <div role="alert" className="space-y-2 text-red-700">
      <p>{error.message}</p>
      <button type="button" className="underline" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
