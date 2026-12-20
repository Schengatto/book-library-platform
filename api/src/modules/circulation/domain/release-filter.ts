import type { BorrowingStatus, ReleaseStatus } from "./borrowing-status";

export interface ReleaseFilter<Id> {
  _id: Id;
  status: BorrowingStatus;
  holdExpiresAt?: { $gt: Date } | { $lte: Date };
}

export function liveHoldFilter<Id>(id: Id, now: Date): ReleaseFilter<Id> {
  return { _id: id, status: "HELD", holdExpiresAt: { $gt: now } };
}

export function releaseFilter<Id>(id: Id, newStatus: ReleaseStatus, now: Date): ReleaseFilter<Id> {
  switch (newStatus) {
    case "CANCELLED":
      return liveHoldFilter(id, now);
    case "EXPIRED":
      return { _id: id, status: "HELD", holdExpiresAt: { $lte: now } };
    case "RETURNED":
    case "PURCHASED":
      return { _id: id, status: "ON_LOAN" };
  }
}
