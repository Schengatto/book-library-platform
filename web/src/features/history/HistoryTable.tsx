import type { ReactNode } from "react";
import { EmptyCell } from "#src/components/EmptyCell";
import { formatBrusselsDate, formatBrusselsDateTime, formatPlainDate } from "#src/components/format-date";
import { formatEuros } from "#src/components/format-euros";
import { focusRing } from "#src/components/ui-classes";
import { BORROWING_STATUS_LABELS, type DeskBorrowing } from "#src/features/circulation/circulation-api";

const CLOSED_LOAN_STATUSES: DeskBorrowing["status"][] = ["RETURNED", "PURCHASED"];

function lateFeesText(item: DeskBorrowing): ReactNode {
  if (CLOSED_LOAN_STATUSES.includes(item.status) || item.lateFeesCents > 0) {
    return formatEuros(item.lateFeesCents);
  }
  return <EmptyCell />;
}

function closingText(item: DeskBorrowing): ReactNode {
  if (item.closedAt !== null) {
    return `closed ${formatBrusselsDate(item.closedAt)}`;
  }
  return item.dueDate === null ? <EmptyCell /> : `due ${formatPlainDate(item.dueDate)}`;
}

function HistoryTableRow({ item }: { item: DeskBorrowing }) {
  return (
    <tr className="border-b border-line">
      <td className="py-2 pr-4">{item.memberEmail ?? "Unknown member"}</td>
      <td className="py-2 pr-4 font-semibold">{item.title}</td>
      <td className="py-2 pr-4 font-mono text-sm text-gray-600">{item.isbn}</td>
      <td className="py-2 pr-4">{BORROWING_STATUS_LABELS[item.status]}</td>
      <td className="py-2 pr-4 text-gray-600">{formatBrusselsDateTime(item.heldAt)}</td>
      <td className="py-2 pr-4 text-gray-600">{closingText(item)}</td>
      <td className="py-2 text-right">{lateFeesText(item)}</td>
    </tr>
  );
}

export function HistoryTable({ items }: { items: DeskBorrowing[] }) {
  return (
    <div role="region" aria-label="Loans history" tabIndex={0} className={`overflow-x-auto ${focusRing}`}>
      <table className="w-full text-left">
        <caption className="sr-only">Loans history</caption>
        <thead>
          <tr className="border-b border-line-strong text-sm text-gray-600">
            <th className="py-2 pr-4">Member</th>
            <th className="py-2 pr-4">Title</th>
            <th className="py-2 pr-4">ISBN</th>
            <th className="py-2 pr-4">Status</th>
            <th className="py-2 pr-4">Held</th>
            <th className="py-2 pr-4">Due or closed</th>
            <th className="py-2 text-right">Late fees</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <HistoryTableRow key={item.id} item={item} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
