import type { Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import type { BorrowingStatus } from "#src/modules/circulation/domain/borrowing-status";
import { statusCondition } from "#src/modules/circulation/domain/status-condition";
import { BORROWING_MODEL, type BorrowingRecord, type StoredBorrowing } from "./borrowing-model";
import type { HistoryPosition } from "./member-borrowing-repository";

export interface DeskHistoryFilter {
  memberId?: Types.ObjectId | undefined;
  referenceId?: Types.ObjectId | undefined;
  status?: BorrowingStatus | undefined;
}

export interface DeskRepository {
  findUserIdByEmail(email: string): Promise<Types.ObjectId | null>;
  findReferenceIdByIsbn(isbn: string): Promise<Types.ObjectId | null>;
  findOpenOfReference(referenceId: Types.ObjectId): Promise<StoredBorrowing[]>;
  findMemberEmails(memberIds: Types.ObjectId[]): Promise<Map<string, string | null>>;
  findHistoryPage(
    filter: DeskHistoryFilter,
    now: Date,
    after: HistoryPosition | null,
    limit: number,
  ): Promise<StoredBorrowing[]>;
}

export function createDeskRepository(connection: Connection): DeskRepository {
  const users = () => connection.model<UserRecord>(USER_MODEL);
  const references = () => connection.model<ReferenceRecord>(REFERENCE_MODEL);
  const borrowings = () => connection.model<BorrowingRecord>(BORROWING_MODEL);

  return {
    async findUserIdByEmail(email) {
      const user = await users().findOne({ email }, { _id: 1 }).lean().exec();
      return user?._id ?? null;
    },

    async findReferenceIdByIsbn(isbn) {
      const reference = await references().findOne({ isbn }, { _id: 1 }).lean().exec();
      return reference?._id ?? null;
    },

    findOpenOfReference(referenceId) {
      return borrowings()
        .find({ referenceId, status: { $in: ["HELD", "ON_LOAN"] } })
        .sort({ heldAt: -1, _id: -1 })
        .lean()
        .exec();
    },

    async findMemberEmails(memberIds) {
      const members = await users().find({ _id: { $in: memberIds } }, { email: 1 }).lean().exec();
      return new Map(members.map((member) => [member._id.toHexString(), member.email]));
    },

    findHistoryPage({ memberId, referenceId, status }, now, after, limit) {
      const conditions = [
        ...(status ? [statusCondition(status, now)] : []),
        ...(after
          ? [{ $or: [{ heldAt: { $lt: after.heldAt } }, { heldAt: after.heldAt, _id: { $lt: after.id } }] }]
          : []),
      ];
      return borrowings()
        .find({
          ...(memberId ? { memberId } : {}),
          ...(referenceId ? { referenceId } : {}),
          ...(conditions.length > 0 ? { $and: conditions } : {}),
        })
        .sort({ heldAt: -1, _id: -1 })
        .limit(limit)
        .lean()
        .exec();
    },
  };
}
