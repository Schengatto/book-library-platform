import type { Connection, Types } from "mongoose";
import { BORROWING_MODEL, type BorrowingRecord, type StoredBorrowing } from "./borrowing-model";

export interface HistoryPosition {
  heldAt: Date;
  id: Types.ObjectId;
}

export interface MemberBorrowingRepository {
  findActive(memberId: Types.ObjectId): Promise<StoredBorrowing[]>;
  findHistoryPage(memberId: Types.ObjectId, after: HistoryPosition | null, limit: number): Promise<StoredBorrowing[]>;
}

export function createMemberBorrowingRepository(connection: Connection): MemberBorrowingRepository {
  const borrowings = () => connection.model<BorrowingRecord>(BORROWING_MODEL);

  return {
    findActive(memberId) {
      return borrowings().find({ memberId, active: true }).sort({ heldAt: -1, _id: -1 }).lean().exec();
    },

    findHistoryPage(memberId, after, limit) {
      const afterPosition = after
        ? { $or: [{ heldAt: { $lt: after.heldAt } }, { heldAt: after.heldAt, _id: { $lt: after.id } }] }
        : {};
      return borrowings()
        .find({ memberId, active: false, ...afterPosition })
        .sort({ heldAt: -1, _id: -1 })
        .limit(limit)
        .lean()
        .exec();
    },
  };
}
