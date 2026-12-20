import type { ClientSession, Connection, QueryFilter, Types } from "mongoose";
import { WAITLIST_MODEL, type StoredWaitlistEntry, type WaitlistEntryRecord } from "./waitlist-model";

export const CLOSED_WAITLIST_LIMIT = 20;

export interface QueuePlace {
  _id: Types.ObjectId;
  referenceId: Types.ObjectId;
  joinedAt: Date;
}

export interface WaitingCandidate {
  _id: Types.ObjectId;
  memberId: Types.ObjectId;
  joinedAt: Date;
}

export interface WaitlistReads {
  readBatch(session: ClientSession, filter: QueryFilter<WaitlistEntryRecord>, limit: number): Promise<WaitingCandidate[]>;
  positionOf(session: ClientSession | null, entry: QueuePlace): Promise<number>;
  findWaiting(memberId: Types.ObjectId, referenceId: Types.ObjectId): Promise<StoredWaitlistEntry | null>;
  listWaitingOfMember(memberId: Types.ObjectId): Promise<StoredWaitlistEntry[]>;
  listClosedOfMember(memberId: Types.ObjectId, limit?: number): Promise<StoredWaitlistEntry[]>;
}

export function createWaitlistReads(connection: Connection): WaitlistReads {
  const entries = () => connection.model<WaitlistEntryRecord>(WAITLIST_MODEL);

  return {
    async positionOf(session, { _id, referenceId, joinedAt }) {
      const ahead = await entries()
        .countDocuments({
          referenceId,
          status: "WAITING",
          $or: [{ joinedAt: { $lt: joinedAt } }, { joinedAt, _id: { $lt: _id } }],
        })
        .session(session)
        .exec();
      return ahead + 1;
    },

    readBatch(session, filter, limit) {
      return entries()
        .find(filter, { memberId: 1, joinedAt: 1 })
        .sort({ joinedAt: 1, _id: 1 })
        .limit(limit)
        .session(session)
        .lean()
        .exec();
    },

    findWaiting(memberId, referenceId) {
      return entries().findOne({ memberId, referenceId, status: "WAITING" }).lean().exec();
    },

    listWaitingOfMember(memberId) {
      return entries().find({ memberId, status: "WAITING" }).sort({ joinedAt: 1, _id: 1 }).lean().exec();
    },

    listClosedOfMember(memberId, limit = CLOSED_WAITLIST_LIMIT) {
      return entries()
        .find({ memberId, status: { $ne: "WAITING" } })
        .sort({ closedAt: -1, _id: -1 })
        .limit(limit)
        .lean()
        .exec();
    },
  };
}
