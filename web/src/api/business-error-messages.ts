import { formErrorMessage } from "#src/components/form-error-message";
import { ApiError } from "./api-error";

export const HOLD_REFUSAL_MESSAGES = {
  limitReached: "You already have 3 holds and loans",
  negativeBalance: "Your balance is negative, top up first",
  belowHoldFee: "Not enough balance, top up first",
  alreadyHasBook: "You already have this book",
} as const;

export const LOAN_PURCHASED_MESSAGE = "This book was purchased through late fees and belongs to the member";

const NEGATIVE_BALANCE_REASON = "NEGATIVE";

const FIXED_MESSAGES: Record<string, string> = {
  LIMIT_REACHED: HOLD_REFUSAL_MESSAGES.limitReached,
  NO_COPY_AVAILABLE: "No copy available, you can join the waitlist",
  ALREADY_HAS_REFERENCE: HOLD_REFUSAL_MESSAGES.alreadyHasBook,
  HOLD_EXPIRED: "This hold has expired",
  LOAN_PURCHASED: LOAN_PURCHASED_MESSAGE,
};

function balanceMessage(error: ApiError): string {
  return error.details.reason === NEGATIVE_BALANCE_REASON
    ? HOLD_REFUSAL_MESSAGES.negativeBalance
    : HOLD_REFUSAL_MESSAGES.belowHoldFee;
}

export function businessErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return formErrorMessage(error);
  }
  if (error.code === "BALANCE_TOO_LOW") {
    return balanceMessage(error);
  }
  return FIXED_MESSAGES[error.code] ?? formErrorMessage(error);
}
