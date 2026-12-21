import type { ReactNode } from "react";
import { Link } from "react-router";
import { ApiError } from "#src/api/api-error";
import { focusRing } from "#src/components/ui-classes";
import type { SearchItem } from "./references-api";

interface ResultRowProps {
  item: SearchItem;
  resultsPath: string;
  actions: ReactNode;
}

export function availabilityText(item: SearchItem): string {
  return item.freeCopies > 0 ? `${String(item.freeCopies)} of ${String(item.copies)} free` : "none free";
}

export const resultList = "divide-y divide-line rounded-xl border border-line bg-card";

const availabilityLabel = "rounded border px-1.5 py-0.5 font-mono text-xs whitespace-nowrap tabular-nums";
const freeCopyLabel = "border-brand-600/30 bg-brand-50 text-brand-700";
const noFreeCopyLabel = "border-line-strong bg-card text-ink-2";

export function ResultRow({ item, resultsPath, actions }: ResultRowProps) {
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <Link
          to={`/references/${item.id}`}
          state={{ resultsPath }}
          className={`font-medium break-words text-ink hover:text-brand-700 hover:underline ${focusRing}`}
        >
          {item.title}
        </Link>
        <p className="text-[13px] break-words text-ink-2">
          {item.author}
          {item.year !== null && (
            <>
              {" "}
              <span className="font-mono text-xs text-muted">{item.year}</span>
            </>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <span className={`${availabilityLabel} ${item.freeCopies > 0 ? freeCopyLabel : noFreeCopyLabel}`}>
          {availabilityText(item)}
        </span>
        {actions}
      </div>
    </li>
  );
}

export function SearchMessage({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-sm text-ink-2">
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
      <button type="button" className="font-semibold underline" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
