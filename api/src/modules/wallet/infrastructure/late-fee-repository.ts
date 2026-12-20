import type { ClientSession, Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import {
  BORROWING_MODEL,
  type BorrowingRecord,
  type StoredBorrowing,
} from "#src/modules/circulation/infrastructure/borrowing-model";

export interface PostedLateDays {
  borrowingId: Types.ObjectId;
  expectedLateDaysPosted: number;
  lateDaysPosted: number;
  addedFeesCents: number;
}

export interface LateFeeRepository {
  findOverdueLoans(session: ClientSession, memberId: Types.ObjectId, today: string): Promise<StoredBorrowing[]>;
  recordPostedDays(session: ClientSession, posted: PostedLateDays): Promise<boolean>;
  debitMember(session: ClientSession, memberId: Types.ObjectId, debitCents: number): Promise<number>;
  removePurchasedCopy(session: ClientSession, referenceId: Types.ObjectId): Promise<void>;
}

export function createLateFeeRepository(connection: Connection): LateFeeRepository {
  const users = () => connection.model<UserRecord>(USER_MODEL);
  const references = () => connection.model<ReferenceRecord>(REFERENCE_MODEL);
  const borrowings = () => connection.model<BorrowingRecord>(BORROWING_MODEL);

  return {
    findOverdueLoans(session, memberId, today) {
      return borrowings()
        .find({ memberId, status: "ON_LOAN", dueDate: { $lt: today } })
        .sort({ _id: 1 })
        .session(session)
        .lean()
        .exec();
    },

    async recordPostedDays(session, { borrowingId, expectedLateDaysPosted, lateDaysPosted, addedFeesCents }) {
      const result = await borrowings().updateOne(
        { _id: borrowingId, status: "ON_LOAN", lateDaysPosted: expectedLateDaysPosted },
        { $set: { lateDaysPosted }, $inc: { lateFeesCents: addedFeesCents } },
        { session },
      );
      return result.modifiedCount === 1;
    },

    async debitMember(session, memberId, debitCents) {
      const member = await users()
        .findOneAndUpdate(
          { _id: memberId, role: "MEMBER" },
          { $inc: { balanceCents: -debitCents } },
          { returnDocument: "after", session, projection: { balanceCents: 1 } },
        )
        .lean()
        .exec();
      if (!member) {
        throw new Error("Member not found while posting late fees");
      }
      return member.balanceCents;
    },

    async removePurchasedCopy(session, referenceId) {
      const result = await references().updateOne(
        { _id: referenceId, copies: { $gt: 0 }, committed: { $gt: 0 } },
        { $inc: { copies: -1, committed: -1 } },
        { session },
      );
      if (result.matchedCount !== 1) {
        throw new Error("Reference has no committed copy to remove after the purchase");
      }
    },
  };
}
