import type { BorrowingSource } from "./borrowing-status";

export const WAITLIST_STATUSES = ["WAITING", "PROMOTED", "LEFT", "CANCELLED"] as const;

export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

export type WaitlistClosingStatus = Extract<WaitlistStatus, "LEFT" | "PROMOTED">;

export function closingStatus(source: BorrowingSource): WaitlistClosingStatus {
  return source === "WAITLIST" ? "PROMOTED" : "LEFT";
}
