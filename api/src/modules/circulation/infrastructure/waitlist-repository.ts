import type { ClientSession, Connection, Types } from "mongoose";
import type { WaitlistClosingStatus } from "#src/modules/circulation/domain/waitlist-entry";
import { WAITLIST_MODEL, type StoredWaitlistEntry, type WaitlistEntryRecord } from "./waitlist-model";

export interface WaitlistMembership {
  memberId: Types.ObjectId;
  referenceId: Types.ObjectId;
}

export interface WaitlistRepository {
  insertWaiting(session: ClientSession, entry: WaitlistEntryRecord): Promise<StoredWaitlistEntry>;
  closeWaiting(
    session: ClientSession,
    membership: WaitlistMembership,
    status: WaitlistClosingStatus,
    closedAt: Date,
  ): Promise<boolean>;
}

export function createWaitlistRepository(connection: Connection): WaitlistRepository {
  const entries = () => connection.model<WaitlistEntryRecord>(WAITLIST_MODEL);

  return {
    async insertWaiting(session, entry) {
      const saved = await new (entries())(entry).save({ session });
      return saved.toObject();
    },

    async closeWaiting(session, { memberId, referenceId }, status, closedAt) {
      const result = await entries()
        .updateOne({ memberId, referenceId, status: "WAITING" }, { $set: { status, closedAt } }, { session })
        .exec();
      return result.modifiedCount === 1;
    },
  };
}
