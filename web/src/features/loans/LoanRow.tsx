import { formatPlainDate } from "#src/components/format-date";
import { formatEuros } from "#src/components/format-euros";
import { formatLateDays } from "#src/components/format-late-days";
import type { BorrowingView } from "#src/features/circulation/circulation-api";

export function LoanRow({ loan }: { loan: BorrowingView }) {
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="font-semibold">{loan.title}</span>
      <span className="text-gray-600">{loan.author}</span>
      {loan.dueDate === null ? null : <span className="text-gray-600">due {formatPlainDate(loan.dueDate)}</span>}
      {loan.lateDaysPosted > 0 ? <span className="text-red-700">{formatLateDays(loan.lateDaysPosted)}</span> : null}
      {loan.lateFeesCents > 0 ? (
        <span className="ml-auto font-semibold text-red-700">late fees {formatEuros(loan.lateFeesCents)}</span>
      ) : null}
    </li>
  );
}
