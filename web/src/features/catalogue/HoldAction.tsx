import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ME_QUERY_KEY, type CurrentUser } from "#src/api/auth";
import { businessErrorMessage } from "#src/api/business-error-messages";
import { formatEuros } from "#src/components/format-euros";
import { primaryButton } from "#src/components/ui-classes";
import { borrowingsKeys, placeHold } from "#src/features/circulation/circulation-api";
import { HOLD_FEE_CENTS, holdButtonState } from "./hold-button-state";
import { myBorrowingText } from "./my-borrowing-text";
import { referencesKeys, type ReferenceDetail } from "./references-api";

const REASON_ID = "hold-reason";

function useHold(referenceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => placeHold(referenceId),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: referencesKeys.detail(referenceId) }),
        queryClient.invalidateQueries({ queryKey: referencesKeys.searches }),
        queryClient.invalidateQueries({ queryKey: borrowingsKeys.all }),
        queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
      ]),
  });
}

export function HoldAction({ reference, me }: { reference: ReferenceDetail; me: CurrentUser }) {
  const hold = useHold(reference.id);
  const state = holdButtonState(reference, me);
  const ownState = reference.myBorrowing === null ? null : myBorrowingText(reference.myBorrowing);

  return (
    <div className="space-y-2">
      {ownState === null ? null : <p className="font-semibold text-brand-700">{ownState}</p>}
      {state.kind === "hidden" ? null : (
        <button
          type="button"
          className={primaryButton}
          disabled={state.kind === "disabled" || hold.isPending}
          aria-describedby={state.kind === "disabled" ? REASON_ID : undefined}
          onClick={() => {
            hold.mutate();
          }}
        >
          Hold ({formatEuros(HOLD_FEE_CENTS)})
        </button>
      )}
      {state.kind === "disabled" ? (
        <p id={REASON_ID} className="text-sm text-gray-600">
          {state.reason}
        </p>
      ) : null}
      <p role="status" className="text-sm text-red-700">
        {hold.isError ? businessErrorMessage(hold.error) : ""}
      </p>
    </div>
  );
}
