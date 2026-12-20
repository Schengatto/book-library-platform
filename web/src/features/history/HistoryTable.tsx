import { formatBrusselsDate, formatBrusselsDateTime, formatPlainDate } from "#src/components/format-date";
import { formatEuros } from "#src/components/format-euros";
import type { DeskBorrowing } from "./history-api";

function closingText(item: DeskBorrowing): string {
  if (item.closedAt !== null) {
    return `closed ${formatBrusselsDate(item.closedAt)}`;
  }
  return item.dueDate === null ? "" : `due ${formatPlainDate(item.dueDate)}`;
}

function HistoryTableRow({ item }: { item: DeskBorrowing }) {
  return (
    <tr className="border-b border-brand-100">
      <td className="py-2 pr-4">{item.memberEmail ?? "Unknown member"}</td>
      <td className="py-2 pr-4 font-semibold">{item.title}</td>
      <td className="py-2 pr-4 text-gray-600">{item.isbn}</td>
      <td className="py-2 pr-4">{item.status}</td>
      <td className="py-2 pr-4 text-gray-600">{formatBrusselsDateTime(item.heldAt)}</td>
      <td className="py-2 pr-4 text-gray-600">{closingText(item)}</td>
      <td className="py-2 text-right">{item.lateFeesCents > 0 ? formatEuros(item.lateFeesCents) : ""}</td>
    </tr>
  );
}

export function HistoryTable({ items }: { items: DeskBorrowing[] }) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr className="border-b border-brand-200 text-sm text-gray-600">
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
  );
}
