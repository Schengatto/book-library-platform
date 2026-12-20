import type { ClientSession, Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import type { ReleaseStatus } from "#src/modules/circulation/domain/borrowing-status";
import type { ReleaseFilter } from "#src/modules/circulation/domain/release-filter";
import { BORROWING_MODEL, type BorrowingRecord, type StoredBorrowing } from "./borrowing-model";

export interface ReleasedMember {
  email: string | null;
  balanceCents: number;
}

export interface ExpiryPosition {
  holdExpiresAt: Date;
  id: Types.ObjectId;
}

export interface ReleaseRepository {
  findBorrowing(session: ClientSession, borrowingId: Types.ObjectId): Promise<StoredBorrowing | null>;
  findMemberBorrowing(
    session: ClientSession,
    borrowingId: Types.ObjectId,
    memberId: Types.ObjectId,
  ): Promise<StoredBorrowing | null>;
  closeBorrowing(
    session: ClientSession,
    filter: ReleaseFilter<Types.ObjectId>,
    newStatus: ReleaseStatus,
    closedAt: Date,
  ): Promise<boolean>;
  uncommitCopy(session: ClientSession, referenceId: Types.ObjectId): Promise<void>;
  releaseMemberCommitment(session: ClientSession, memberId: Types.ObjectId): Promise<ReleasedMember | null>;
  creditMember(session: ClientSession, memberId: Types.ObjectId, amountCents: number): Promise<number>;
  findExpiredHolds(now: Date, limit: number, after: ExpiryPosition | null): Promise<StoredBorrowing[]>;
}

export function createReleaseRepository(connection: Connection): ReleaseRepository {
  const users = () => connection.model<UserRecord>(USER_MODEL);
  const references = () => connection.model<ReferenceRecord>(REFERENCE_MODEL);
  const borrowings = () => connection.model<BorrowingRecord>(BORROWING_MODEL);

  return {
    findBorrowing(session, borrowingId) {
      return borrowings().findById(borrowingId).session(session).lean().exec();
    },

    findMemberBorrowing(session, borrowingId, memberId) {
      return borrowings().findOne({ _id: borrowingId, memberId }).session(session).lean().exec();
    },

    async closeBorrowing(session, filter, newStatus, closedAt) {
      const result = await borrowings().updateOne(
        filter,
        { $set: { status: newStatus, active: false, closedAt } },
        { session },
      );
      return result.modifiedCount === 1;
    },

    async uncommitCopy(session, referenceId) {
      const result = await references().updateOne(
        { _id: referenceId, committed: { $gt: 0 } },
        { $inc: { committed: -1 } },
        { session },
      );
      if (result.matchedCount !== 1) {
        throw new Error("Reference has no committed copy to release");
      }
    },

    releaseMemberCommitment(session, memberId) {
      return users()
        .findOneAndUpdate(
          { _id: memberId, role: "MEMBER", commitments: { $gt: 0 } },
          { $inc: { commitments: -1 } },
          { returnDocument: "after", session, projection: { email: 1, balanceCents: 1 } },
        )
        .lean()
        .exec();
    },

    async creditMember(session, memberId, amountCents) {
      const member = await users()
        .findOneAndUpdate(
          { _id: memberId, role: "MEMBER" },
          { $inc: { balanceCents: amountCents } },
          { returnDocument: "after", session, projection: { balanceCents: 1 } },
        )
        .lean()
        .exec();
      if (!member) {
        throw new Error("Member not found while crediting the balance");
      }
      return member.balanceCents;
    },

    findExpiredHolds(now, limit, after) {
      const afterPosition = after
        ? {
            $or: [
              { holdExpiresAt: { $gt: after.holdExpiresAt } },
              { holdExpiresAt: after.holdExpiresAt, _id: { $gt: after.id } },
            ],
          }
        : {};
      return borrowings()
        .find({ status: "HELD", holdExpiresAt: { $lte: now }, ...afterPosition })
        .sort({ holdExpiresAt: 1, _id: 1 })
        .limit(limit)
        .lean()
        .exec();
    },
  };
}
