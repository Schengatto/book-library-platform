import type { BorrowingStatus } from "./borrowing-status";

export type StatusCondition =
  | { status: BorrowingStatus; holdExpiresAt?: { $gt: Date } }
  | { $or: [{ status: "EXPIRED" }, { status: "HELD"; holdExpiresAt: { $lte: Date } }] };

export function statusCondition(status: BorrowingStatus, now: Date): StatusCondition {
  if (status === "EXPIRED") {
    return { $or: [{ status: "EXPIRED" }, { status: "HELD", holdExpiresAt: { $lte: now } }] };
  }
  if (status === "HELD") {
    return { status: "HELD", holdExpiresAt: { $gt: now } };
  }
  return { status };
}
