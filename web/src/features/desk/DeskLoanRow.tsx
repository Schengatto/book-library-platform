import { formatPlainDate } from "#src/components/format-date";
import { formatEuros } from "#src/components/format-euros";
import { formatLateDays } from "#src/components/format-late-days";
import { primaryButton } from "#src/components/ui-classes";
import type { DeskBorrowing } from "#src/features/circulation/circulation-api";
import { useRecordReturn, type DeskRowActions } from "./desk-api";
import { deskErrorMessage } from "./desk-error-message";

interface DeskLoanRowProps {
  loan: DeskBorrowing;
  actions: DeskRowActions;
}

export function DeskLoanRow({ loan, actions }: DeskLoanRowProps) {
  const recordReturn = useRecordReturn({
    onSuccess: (view) => {
      actions.onNotice(`${view.title}: returned, late fees ${formatEuros(view.lateFeesCents)}`);
    },
    onError: (error) => {
      actions.onError(loan.title, deskErrorMessage(error));
    },
  });

  return (
    <li className="flex flex-wrap items-center gap-4 py-3">
      <span className="font-semibold">{loan.title}</span>
      <span className="text-gray-600">{loan.memberEmail ?? "Unknown member"}</span>
      {loan.dueDate === null ? null : <span className="text-gray-600">due {formatPlainDate(loan.dueDate)}</span>}
      {loan.lateDays > 0 ? <span className="text-red-700">{formatLateDays(loan.lateDays)}</span> : null}
      {loan.lateFeesCents > 0 ? (
        <span className="font-semibold text-red-700">late fees {formatEuros(loan.lateFeesCents)}</span>
      ) : null}
      <button
        type="button"
        className={`${primaryButton} ml-auto`}
        disabled={recordReturn.isPending}
        aria-label={`Record return of ${loan.title}`}
        onClick={() => {
          recordReturn.mutate(loan);
        }}
      >
        Record return
      </button>
    </li>
  );
}
