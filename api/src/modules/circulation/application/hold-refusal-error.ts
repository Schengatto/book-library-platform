import { explainMemberRefusal, type MemberStanding } from "#src/modules/circulation/domain/hold-eligibility";
import { AppError } from "#src/shared/errors/app-error";
import type { HoldRefusal } from "./hold-refused";

function explainMemberMiss(standing: MemberStanding | null): Error {
  if (!standing) {
    return new AppError("UNAUTHENTICATED", 401, "Authentication required");
  }
  const outcome = explainMemberRefusal(standing);
  switch (outcome) {
    case "LIMIT_REACHED":
      return new AppError("LIMIT_REACHED", 409, "You already have 3 holds and loans");
    case "NEGATIVE":
      return new AppError("BALANCE_TOO_LOW", 409, "Your balance is negative, top up first", { reason: outcome });
    case "BELOW_HOLD_FEE":
      return new AppError("BALANCE_TOO_LOW", 409, "Not enough balance, top up first", { reason: outcome });
    case "ELIGIBLE":
      return new Error("Hold refused for an eligible member");
  }
}

export function holdRefusalError(refusal: HoldRefusal): Error {
  switch (refusal.reason) {
    case "MEMBER_NOT_ELIGIBLE":
      return explainMemberMiss(refusal.standing);
    case "REFERENCE_NOT_FOUND":
      return new AppError("NOT_FOUND", 404, "Reference not found");
    case "NO_FREE_COPY":
      return new AppError("NO_COPY_AVAILABLE", 409, "No copy available, you can join the waitlist");
    case "ALREADY_HAS_REFERENCE":
      return new AppError("ALREADY_HAS_REFERENCE", 409, "You already have this book");
  }
}
