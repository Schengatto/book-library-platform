import { AppError } from "#src/shared/errors/app-error";
import type { BorrowingSource } from "./borrowing-status";

export const WAITLIST_STATUSES = ["WAITING", "PROMOTED", "LEFT", "CANCELLED"] as const;

export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

export type WaitlistClosingStatus = Extract<WaitlistStatus, "LEFT" | "PROMOTED">;

export function closingStatus(source: BorrowingSource): WaitlistClosingStatus {
  return source === "WAITLIST" ? "PROMOTED" : "LEFT";
}

const SKIPPABLE_SERVE_CODES: readonly string[] = ["LIMIT_REACHED", "BALANCE_TOO_LOW"];

export function isSkippableServeError(error: unknown): boolean {
  return error instanceof AppError && SKIPPABLE_SERVE_CODES.includes(error.code);
}
