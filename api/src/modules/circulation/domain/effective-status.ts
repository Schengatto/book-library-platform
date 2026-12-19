import type { BorrowingStatus } from "./borrowing-status";

export interface StatusSnapshot {
  status: BorrowingStatus;
  holdExpiresAt: Date;
}

export function effectiveStatus(borrowing: StatusSnapshot, now: Date): BorrowingStatus {
  const holdHasExpired = borrowing.holdExpiresAt.getTime() <= now.getTime();
  return borrowing.status === "HELD" && holdHasExpired ? "EXPIRED" : borrowing.status;
}
