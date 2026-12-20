import type { Connection, Types } from "mongoose";
import {
  BORROWING_MODEL,
  type BorrowingRecord,
  type StoredBorrowing,
} from "#src/modules/circulation/infrastructure/borrowing-model";

export interface LoanBatchRepository {
  findOverdueLoans(today: string, limit: number, afterId: Types.ObjectId | null): Promise<StoredBorrowing[]>;
  findPurchasableLoans(today: string, limit: number, afterId: Types.ObjectId | null): Promise<StoredBorrowing[]>;
}

export function createLoanBatchRepository(connection: Connection): LoanBatchRepository {
  const borrowings = () => connection.model<BorrowingRecord>(BORROWING_MODEL);

  const findBatch = (dayFilter: object, limit: number, afterId: Types.ObjectId | null) =>
    borrowings()
      .find({ status: "ON_LOAN", ...dayFilter, ...(afterId ? { _id: { $gt: afterId } } : {}) })
      .sort({ _id: 1 })
      .limit(limit)
      .lean()
      .exec();

  return {
    findOverdueLoans(today, limit, afterId) {
      return findBatch({ dueDate: { $lt: today } }, limit, afterId);
    },

    findPurchasableLoans(today, limit, afterId) {
      return findBatch({ purchaseDay: { $lte: today } }, limit, afterId);
    },
  };
}
