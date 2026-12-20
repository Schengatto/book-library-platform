import { businessErrorMessage, LOAN_PURCHASED_MESSAGE } from "#src/api/business-error-messages";
import { formatPlainDate } from "#src/components/format-date";
import { formatEuros } from "#src/components/format-euros";
import { primaryButton } from "#src/components/ui-classes";
import type { DeskBorrowing } from "#src/features/history/history-api";
import { useRecordReturn, type DeskRowActions } from "./desk-api";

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
      actions.onError(businessErrorMessage(error));
    },
  });
  const isPurchased = loan.status === "PURCHASED";

  return (
    <li className="flex flex-wrap items-center gap-4 py-3">
      <span className="font-semibold">{loan.title}</span>
      <span className="text-gray-600">{loan.memberEmail ?? "Unknown member"}</span>
      {loan.dueDate === null ? null : <span className="text-gray-600">due {formatPlainDate(loan.dueDate)}</span>}
      {loan.lateFeesCents > 0 ? (
        <span className="font-semibold text-red-700">late fees {formatEuros(loan.lateFeesCents)}</span>
      ) : null}
      {isPurchased ? (
        <span className="ml-auto font-semibold text-gray-700">{LOAN_PURCHASED_MESSAGE}</span>
      ) : (
        <button
          type="button"
          className={`${primaryButton} ml-auto`}
          disabled={recordReturn.isPending}
          aria-label={`Record return of ${loan.title}`}
          onClick={() => {
            recordReturn.mutate(loan.id);
          }}
        >
          Record return
        </button>
      )}
    </li>
  );
}
