import type { QueryFilter, Types } from "mongoose";
import type { WaitlistEntryRecord } from "./waitlist-model";

export interface BatchPosition {
  joinedAt: Date;
  id: Types.ObjectId;
}

export function nextBatchFilter(
  referenceId: Types.ObjectId,
  after: BatchPosition | null,
): QueryFilter<WaitlistEntryRecord> {
  const waiting = { referenceId, status: "WAITING" as const };
  if (!after) {
    return waiting;
  }
  return {
    ...waiting,
    $or: [{ joinedAt: { $gt: after.joinedAt } }, { joinedAt: after.joinedAt, _id: { $gt: after.id } }],
  };
}
