import { useState } from "react";
import { useLateFeeRows, type LateFeeGroupLine } from "#src/api/wallet";
import { formErrorMessage } from "#src/components/form-error-message";
import { formatBrusselsDateTime, formatPlainDayMonth } from "#src/components/format-date";
import { LoadMoreButton } from "./LoadMoreButton";
import { formatSignedEuros } from "./signed-euros";

function daysLabel(days: number): string {
  return days === 1 ? "1 day" : `${String(days)} days`;
}

function LateFeeRows({ borrowingId }: { borrowingId: string }) {
  const rows = useLateFeeRows(borrowingId);

  if (rows.isError && !rows.data) {
    return (
      <p role="alert" className="text-sm text-red-700">
        {formErrorMessage(rows.error)}
      </p>
    );
  }
  if (!rows.data) {
    return <p className="text-sm text-gray-500">Loading</p>;
  }
  return (
    <div className="space-y-2">
      <ul className="divide-y divide-brand-100">
        {rows.data.pages
          .flatMap((page) => page.rows)
          .map((row) => (
            <li key={row.id} className="flex items-center gap-4 py-2 pl-6 text-sm">
              <span className="text-gray-600">{formatBrusselsDateTime(row.createdAt)}</span>
              <span>Late fee</span>
              {row.day === undefined ? null : <span className="text-gray-600">day {formatPlainDayMonth(row.day)}</span>}
              <span className="ml-auto">{formatSignedEuros(row.amountCents)}</span>
            </li>
          ))}
      </ul>
      <LoadMoreButton
        hasMore={rows.hasNextPage}
        isLoading={rows.isFetchingNextPage}
        onLoadMore={() => void rows.fetchNextPage()}
      />
      {rows.isFetchNextPageError ? (
        <p role="alert" className="text-sm text-red-700">
          {formErrorMessage(rows.error)}
        </p>
      ) : null}
    </div>
  );
}

export function LateFeeGroup({ group }: { group: LateFeeGroupLine }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <li className="py-3">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => {
          setExpanded((current) => !current);
        }}
        className="flex w-full items-center gap-4 text-left"
      >
        <span className="text-gray-600">{formatBrusselsDateTime(group.lastAt)}</span>
        <span className="font-semibold">Late fees</span>
        <span className="text-gray-600">
          {group.title ?? "Unknown book"}, {daysLabel(group.days)}
        </span>
        <span className="ml-auto">{formatSignedEuros(group.totalCents)}</span>
      </button>
      {expanded ? <LateFeeRows borrowingId={group.borrowingId} /> : null}
    </li>
  );
}
