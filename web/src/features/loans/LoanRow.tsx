import { formatPlainDate } from "#src/components/format-date";
import { formatEuros } from "#src/components/format-euros";
import { formatLateDays } from "#src/components/format-late-days";
import type { BorrowingView } from "#src/features/circulation/circulation-api";
import { BookTitleBlock } from "./BookTitleBlock";

const stamp = "inline-block -rotate-[1.5deg] rounded-sm border-[1.5px] px-2 py-0.5 font-mono text-xs tabular-nums";
const onTimeStamp = `${stamp} border-brand-700/55 text-brand-700`;
const lateStamp = `${stamp} border-red-700/55 text-red-700`;

export function LoanRow({ loan }: { loan: BorrowingView }) {
  return (
    <li className="flex items-center gap-4 px-5 py-3">
      <BookTitleBlock isbn={loan.isbn} title={loan.title} author={loan.author} />
      {loan.lateDaysPosted > 0 ? <span className="text-sm text-red-700">{formatLateDays(loan.lateDaysPosted)}</span> : null}
      {loan.dueDate === null ? null : (
        <span className={loan.lateDaysPosted > 0 ? lateStamp : onTimeStamp}>due {formatPlainDate(loan.dueDate)}</span>
      )}
      {loan.lateFeesCents > 0 ? (
        <span className="font-medium text-red-700 tabular-nums">late fees {formatEuros(loan.lateFeesCents)}</span>
      ) : null}
    </li>
  );
}
