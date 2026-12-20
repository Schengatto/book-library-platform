import type { ClientSession, Connection, Types } from "mongoose";
import type { WaitlistClosingStatus } from "#src/modules/circulation/domain/waitlist-entry";
import { WAITLIST_MODEL, type StoredWaitlistEntry, type WaitlistEntryRecord } from "./waitlist-model";

export interface WaitlistMembership {
  memberId: Types.ObjectId;
  referenceId: Types.ObjectId;
}

export type CancelledWaitlistEntry = Pick<StoredWaitlistEntry, "_id" | "memberId" | "title" | "author">;

export interface WaitlistRepository {
  insertWaiting(session: ClientSession, entry: WaitlistEntryRecord): Promise<StoredWaitlistEntry>;
  closeWaiting(
    session: ClientSession,
    membership: WaitlistMembership,
    status: WaitlistClosingStatus,
    closedAt: Date,
  ): Promise<boolean>;
  cancelAllWaitingOfReference(
    session: ClientSession,
    referenceId: Types.ObjectId,
    closedAt: Date,
  ): Promise<CancelledWaitlistEntry[]>;
  leaveAllWaitingOfMember(session: ClientSession, memberId: Types.ObjectId, closedAt: Date): Promise<Types.ObjectId[]>;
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

    async cancelAllWaitingOfReference(session, referenceId, closedAt) {
      const filter = { referenceId, status: "WAITING" } as const;
      const waiting = await entries()
        .find(filter, { memberId: 1, title: 1, author: 1 }, { session })
        .lean<CancelledWaitlistEntry[]>()
        .exec();
      if (waiting.length > 0) {
        await entries().updateMany(filter, { $set: { status: "CANCELLED", closedAt } }, { session }).exec();
      }
      return waiting;
    },

    async leaveAllWaitingOfMember(session, memberId, closedAt) {
      const filter = { memberId, status: "WAITING" } as const;
      const waiting = await entries()
        .find(filter, { referenceId: 1 }, { session })
        .lean<Pick<StoredWaitlistEntry, "referenceId">[]>()
        .exec();
      if (waiting.length > 0) {
        await entries().updateMany(filter, { $set: { status: "LEFT", closedAt } }, { session }).exec();
      }
      return waiting.map((entry) => entry.referenceId);
    },
  };
}
