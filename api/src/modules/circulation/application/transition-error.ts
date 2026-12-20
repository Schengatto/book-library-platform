import { effectiveStatus } from "#src/modules/circulation/domain/effective-status";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { AppError } from "#src/shared/errors/app-error";

export type TransitionAction = "CANCEL" | "PICKUP" | "RETURN";

const NOT_FOUND_MESSAGE: Record<TransitionAction, string> = {
  CANCEL: "No active hold",
  PICKUP: "No active hold",
  RETURN: "No active loan",
};

export function transitionNotFound(action: TransitionAction): AppError {
  return new AppError("NOT_FOUND", 404, NOT_FOUND_MESSAGE[action]);
}

export function loanPurchasedError(): AppError {
  return new AppError("LOAN_PURCHASED", 409, "This book was purchased through late fees and belongs to the member");
}

export function explainMissedTransition(
  action: TransitionAction,
  borrowing: StoredBorrowing | null,
  now: Date,
): AppError {
  if (!borrowing) {
    return transitionNotFound(action);
  }
  const status = effectiveStatus(borrowing, now);
  if (action !== "RETURN" && status === "EXPIRED") {
    return new AppError("HOLD_EXPIRED", 409, "This hold has expired");
  }
  if (action === "RETURN" && status === "PURCHASED") {
    return loanPurchasedError();
  }
  return transitionNotFound(action);
}
