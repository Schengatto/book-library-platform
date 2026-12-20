import type { ClientSession, Connection, Types } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";

export interface WaitingReference {
  isbn: string;
  title: string;
  author: string;
}

export interface WaitingCountRepository {
  incrementWaitingIfNoFreeCopy(session: ClientSession, referenceId: Types.ObjectId): Promise<WaitingReference | null>;
  decrementWaitingCount(session: ClientSession, referenceId: Types.ObjectId): Promise<void>;
  decrementWaitingCounts(session: ClientSession, referenceIds: Types.ObjectId[]): Promise<void>;
}

export function createWaitingCountRepository(connection: Connection): WaitingCountRepository {
  const references = () => connection.model<ReferenceRecord>(REFERENCE_MODEL);

  return {
    incrementWaitingIfNoFreeCopy(session, referenceId) {
      return references()
        .findOneAndUpdate(
          { _id: referenceId, $expr: { $gte: ["$committed", "$copies"] } },
          { $inc: { waitingCount: 1 } },
          { session, projection: { isbn: 1, title: 1, author: 1 } },
        )
        .lean()
        .exec();
    },

    async decrementWaitingCount(session, referenceId) {
      await references()
        .updateOne({ _id: referenceId, waitingCount: { $gt: 0 } }, { $inc: { waitingCount: -1 } }, { session })
        .exec();
    },

    async decrementWaitingCounts(session, referenceIds) {
      if (referenceIds.length === 0) {
        return;
      }
      await references().bulkWrite(
        referenceIds.map((referenceId) => ({
          updateOne: { filter: { _id: referenceId, waitingCount: { $gt: 0 } }, update: { $inc: { waitingCount: -1 } } },
        })),
        { session },
      );
    },
  };
}
