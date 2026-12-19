import { ApiError } from "#src/api/api-error";

const RATE_LIMITED_MESSAGE = "Too many attempts, retry later";
const UNKNOWN_ERROR_MESSAGE = "Something went wrong";

export function formErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return UNKNOWN_ERROR_MESSAGE;
  }
  return error.code === "RATE_LIMITED" ? RATE_LIMITED_MESSAGE : error.message;
}
