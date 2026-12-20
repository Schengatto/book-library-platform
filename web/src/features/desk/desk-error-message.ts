import { ApiError } from "#src/api/api-error";
import { businessErrorMessage } from "#src/api/business-error-messages";

export const NO_LONGER_ACTIVE_MESSAGE = "This hold or loan is no longer active";

export function deskErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === "NOT_FOUND") {
    return NO_LONGER_ACTIVE_MESSAGE;
  }
  return businessErrorMessage(error);
}
