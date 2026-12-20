import { formatBrusselsDateTime, formatPlainDate } from "#src/components/format-date";
import { primaryButton } from "#src/components/ui-classes";
import type { DeskBorrowing } from "#src/features/circulation/circulation-api";
import { useConfirmPickup, type DeskRowActions } from "./desk-api";
import { deskErrorMessage } from "./desk-error-message";

interface DeskHoldRowProps {
  hold: DeskBorrowing;
  actions: DeskRowActions;
}

export function DeskHoldRow({ hold, actions }: DeskHoldRowProps) {
  const pickup = useConfirmPickup({
    onSuccess: (view) => {
      const due = view.dueDate === null ? "" : `, due ${formatPlainDate(view.dueDate)}`;
      actions.onNotice(`${view.title}: pickup confirmed${due}`);
    },
    onError: (error) => {
      actions.onError(hold.title, deskErrorMessage(error));
    },
  });
  const isExpired = hold.status === "EXPIRED";

  return (
    <li className="flex flex-wrap items-center gap-4 py-3">
      <span className="font-semibold">{hold.title}</span>
      <span className="text-gray-600">{hold.memberEmail ?? "Unknown member"}</span>
      {isExpired ? (
        <span className="ml-auto font-semibold text-red-700">
          Expired {formatBrusselsDateTime(hold.holdExpiresAt)}, this hold cannot be confirmed
        </span>
      ) : (
        <>
          <span className="text-gray-600">expires {formatBrusselsDateTime(hold.holdExpiresAt)}</span>
          <button
            type="button"
            className={`${primaryButton} ml-auto`}
            disabled={pickup.isPending}
            aria-label={`Confirm pickup of ${hold.title}`}
            onClick={() => {
              pickup.mutate(hold);
            }}
          >
            Confirm pickup
          </button>
        </>
      )}
    </li>
  );
}
