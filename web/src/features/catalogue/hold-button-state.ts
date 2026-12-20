import type { CurrentUser } from "#src/api/auth";
import { HOLD_REFUSAL_MESSAGES } from "#src/api/business-error-messages";
import { MAX_COMMITMENTS } from "#src/features/circulation/commitment-limit";
import type { ReferenceDetail } from "./references-api";

export const HOLD_FEE_CENTS = 300;

export type HoldButtonState = { kind: "hidden" } | { kind: "enabled" } | { kind: "disabled"; reason: string };

function refusalReason(reference: ReferenceDetail, me: CurrentUser): string | null {
  if (me.commitments >= MAX_COMMITMENTS) {
    return HOLD_REFUSAL_MESSAGES.limitReached;
  }
  if (me.balanceCents < 0) {
    return HOLD_REFUSAL_MESSAGES.negativeBalance;
  }
  if (me.balanceCents < HOLD_FEE_CENTS) {
    return HOLD_REFUSAL_MESSAGES.belowHoldFee;
  }
  return reference.myBorrowing === null ? null : HOLD_REFUSAL_MESSAGES.alreadyHasBook;
}

export function holdButtonState(reference: ReferenceDetail, me: CurrentUser): HoldButtonState {
  if (reference.freeCopies === 0) {
    return { kind: "hidden" };
  }
  const reason = refusalReason(reference, me);
  return reason === null ? { kind: "enabled" } : { kind: "disabled", reason };
}
