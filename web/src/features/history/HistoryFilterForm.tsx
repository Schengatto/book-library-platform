import { useState, type SubmitEvent } from "react";
import { input, primaryButton, select } from "#src/components/ui-classes";
import { BORROWING_STATUS_LABELS, BORROWING_STATUSES, type BorrowingStatus } from "#src/features/circulation/circulation-api";
import { EMPTY_HISTORY_FILTERS, type HistoryFilters } from "./history-api";

interface HistoryFilterFormProps {
  onApply: (filters: HistoryFilters) => void;
}

function isBorrowingStatus(value: string): value is BorrowingStatus {
  return BORROWING_STATUSES.some((status) => status === value);
}

export function HistoryFilterForm({ onApply }: HistoryFilterFormProps) {
  const [draft, setDraft] = useState<HistoryFilters>(EMPTY_HISTORY_FILTERS);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onApply(draft);
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-4">
      <label className="block min-w-64 space-y-1">
        <span className="text-sm font-semibold">Member email</span>
        <input
          type="text"
          className={input}
          value={draft.email}
          onChange={(event) => {
            setDraft({ ...draft, email: event.target.value });
          }}
        />
      </label>
      <label className="block min-w-48 space-y-1">
        <span className="text-sm font-semibold">ISBN</span>
        <input
          type="text"
          className={input}
          value={draft.isbn}
          onChange={(event) => {
            setDraft({ ...draft, isbn: event.target.value });
          }}
        />
      </label>
      <label className="block min-w-40 space-y-1">
        <span className="text-sm font-semibold">Status</span>
        <select
          className={select}
          value={draft.status}
          onChange={(event) => {
            const { value } = event.target;
            setDraft({ ...draft, status: isBorrowingStatus(value) ? value : "" });
          }}
        >
          <option value="">All</option>
          {BORROWING_STATUSES.map((status) => (
            <option key={status} value={status}>
              {BORROWING_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={primaryButton}>
        Apply filters
      </button>
    </form>
  );
}
