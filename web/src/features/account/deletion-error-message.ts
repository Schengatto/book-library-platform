import type { ApiError } from "#src/api/api-error";
import { formatEuros } from "#src/components/format-euros";
import { formErrorMessage } from "#src/components/form-error-message";

function numberDetail(error: ApiError, name: string): number | null {
  const value = error.details[name];
  return typeof value === "number" ? value : null;
}

function commitmentsMessage(commitments: number): string {
  const openItems = commitments === 1 ? "1 active hold or loan" : `${String(commitments)} active holds and loans`;
  return `You still have ${openItems}: return the books and cancel the holds first`;
}

function topUpMessage(amountToTopUpCents: number): string {
  return `Your balance is negative: top up ${formatEuros(amountToTopUpCents)} to bring it back to ${formatEuros(0)}`;
}

export function deletionErrorMessage(error: ApiError): string {
  const commitments = numberDetail(error, "commitments");
  const amountToTopUpCents = numberDetail(error, "amountToTopUpCents");
  if (error.code === "HAS_COMMITMENTS" && commitments !== null) {
    return commitmentsMessage(commitments);
  }
  if (error.code === "NEGATIVE_BALANCE" && amountToTopUpCents !== null) {
    return topUpMessage(amountToTopUpCents);
  }
  return formErrorMessage(error);
}
