import { businessErrorMessage, HOLD_REFUSAL_MESSAGES } from "#src/api/business-error-messages";
import { formatEuros } from "#src/components/format-euros";
import { secondaryButton } from "#src/components/ui-classes";
import { HOLD_FEE_CENTS } from "#src/features/catalogue/hold-button-state";
import type { ReferenceDetail } from "#src/features/catalogue/references-api";
import { ordinal } from "./ordinal";
import { useJoinWaitlist, useLeaveWaitlist } from "./waitlist-api";

const REASON_ID = "waitlist-reason";
const CHARGE_NOTE_ID = "waitlist-charge-note";
const CHARGE_NOTE = `${formatEuros(HOLD_FEE_CENTS)} will be charged automatically when a copy is assigned`;

interface JoinControlsProps {
  reference: ReferenceDetail;
  onJoin: () => void;
  isPending: boolean;
}

function JoinControls({ reference, onJoin, isPending }: JoinControlsProps) {
  const reason = reference.myBorrowing === null ? null : HOLD_REFUSAL_MESSAGES.alreadyHasBook;
  const describedBy = reason === null ? CHARGE_NOTE_ID : `${REASON_ID} ${CHARGE_NOTE_ID}`;
  return (
    <>
      <button
        type="button"
        className={secondaryButton}
        disabled={reason !== null || isPending}
        aria-describedby={describedBy}
        onClick={onJoin}
      >
        Join waitlist
      </button>
      {reason === null ? null : (
        <p id={REASON_ID} className="text-sm text-gray-600">
          {reason}
        </p>
      )}
      <p id={CHARGE_NOTE_ID} className="text-sm text-gray-600">
        {CHARGE_NOTE}
      </p>
    </>
  );
}

export function WaitlistAction({ reference }: { reference: ReferenceDetail }) {
  const join = useJoinWaitlist(reference.id);
  const leave = useLeaveWaitlist(reference.id);
  const { myWaitlist } = reference;
  const hasActedElsewhere = reference.myBorrowing !== null;
  const failure = hasActedElsewhere ? null : ([join, leave].find((mutation) => mutation.isError)?.error ?? null);
  const canJoin = myWaitlist === null && reference.freeCopies === 0;

  return (
    <div className="space-y-2">
      {canJoin ? (
        <JoinControls
          reference={reference}
          isPending={join.isPending}
          onJoin={() => {
            leave.reset();
            join.mutate();
          }}
        />
      ) : null}
      {myWaitlist === null ? null : (
        <>
          <p className="font-semibold text-brand-700">You are {ordinal(myWaitlist.position)} on the waitlist</p>
          <button
            type="button"
            className={secondaryButton}
            disabled={leave.isPending}
            onClick={() => {
              join.reset();
              leave.mutate();
            }}
          >
            Leave
          </button>
        </>
      )}
      <p role="status" className="text-sm text-red-700">
        {failure === null ? "" : businessErrorMessage(failure)}
      </p>
    </div>
  );
}
