import { formatBrusselsDate } from "#src/components/format-date";
import type { ClosedWaitlistEntry, WaitlistStatus } from "./waitlist-types";

const STATUS_LABELS: Record<WaitlistStatus, string> = {
  WAITING: "waiting",
  PROMOTED: "promoted",
  LEFT: "left",
  CANCELLED: "cancelled",
};

function statusText(entry: ClosedWaitlistEntry): string {
  const label = STATUS_LABELS[entry.status];
  return entry.closedAt === null ? label : `${label} ${formatBrusselsDate(entry.closedAt)}`;
}

export function PastWaitlistRow({ entry }: { entry: ClosedWaitlistEntry }) {
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="font-semibold">{entry.title}</span>
      <span className="text-gray-600">{entry.author}</span>
      <span className="text-gray-600">waitlist</span>
      <span className="text-gray-600">{statusText(entry)}</span>
    </li>
  );
}
