import { useState } from "react";
import { formErrorMessage } from "#src/components/form-error-message";
import { pageHeading, secondaryButton } from "#src/components/ui-classes";
import { EMPTY_HISTORY_FILTERS, flattenHistory, useHistory, type HistoryFilters } from "./history-api";
import { HistoryFilterForm } from "./HistoryFilterForm";
import { HistoryTable } from "./HistoryTable";

function HistoryBody({ filters }: { filters: HistoryFilters }) {
  const history = useHistory(filters);

  if (history.isError && !history.data) {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-red-700">{formErrorMessage(history.error)}</p>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            void history.refetch();
          }}
        >
          Retry
        </button>
      </div>
    );
  }
  if (!history.data) {
    return (
      <p role="status" className="text-gray-500">
        Loading
      </p>
    );
  }

  const items = flattenHistory(history.data.pages);
  const refreshFailed = history.isError && !history.isFetchNextPageError;

  return (
    <div className="space-y-4">
      {refreshFailed ? (
        <p role="alert" className="text-sm text-red-700">
          {formErrorMessage(history.error)}
        </p>
      ) : null}
      {items.length === 0 ? <p className="text-gray-600">No holds or loans found</p> : <HistoryTable items={items} />}
      {history.hasNextPage ? (
        <button
          type="button"
          className={secondaryButton}
          disabled={history.isFetchingNextPage}
          onClick={() => void history.fetchNextPage()}
        >
          Load more
        </button>
      ) : null}
      {history.isFetchNextPageError ? (
        <p role="alert" className="text-sm text-red-700">
          {formErrorMessage(history.error)}
        </p>
      ) : null}
    </div>
  );
}

export function HistoryPage() {
  const [filters, setFilters] = useState<HistoryFilters>(EMPTY_HISTORY_FILTERS);

  return (
    <section className="space-y-6">
      <h1 className={pageHeading}>Loans history</h1>
      <HistoryFilterForm onApply={setFilters} />
      <HistoryBody filters={filters} />
    </section>
  );
}
