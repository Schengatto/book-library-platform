import { Types, type Connection } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import type { StoredWalletTransaction } from "./ledger-repository";
import type { WalletPosition } from "./wallet-cursor";
import { WALLET_TRANSACTION_MODEL, type WalletTransactionRecord } from "./wallet-transaction-model";

export interface LateFeeGroupRow {
  borrowingId: string;
  days: number;
  totalCents: number;
  lastAt: Date;
  lastId: Types.ObjectId;
}

export interface WalletReadRepository {
  findBalance(memberId: Types.ObjectId): Promise<number>;
  findTransactionRows(
    memberId: Types.ObjectId,
    after: WalletPosition | null,
    limit: number,
  ): Promise<StoredWalletTransaction[]>;
  findLateFeeGroups(memberId: Types.ObjectId, after: WalletPosition | null, limit: number): Promise<LateFeeGroupRow[]>;
  findLateFeeRows(
    memberId: Types.ObjectId,
    borrowingId: string,
    after: WalletPosition | null,
    limit: number,
  ): Promise<StoredWalletTransaction[]>;
  findTitles(borrowingIds: string[]): Promise<Map<string, string>>;
  isLoanOfMember(memberId: Types.ObjectId, borrowingId: Types.ObjectId): Promise<boolean>;
}

interface GroupAggregate {
  _id: string;
  days: number;
  totalCents: number;
  lastAt: Date;
  lastId: Types.ObjectId;
}

const olderThan = (after: WalletPosition | null, timeField: string, idField: string) =>
  after
    ? { $or: [{ [timeField]: { $lt: after.createdAt } }, { [timeField]: after.createdAt, [idField]: { $lt: after.id } }] }
    : {};

export function createWalletReadRepository(connection: Connection): WalletReadRepository {
  const transactions = () => connection.model<WalletTransactionRecord>(WALLET_TRANSACTION_MODEL);
  const borrowings = () => connection.model<BorrowingRecord>(BORROWING_MODEL);

  return {
    async findBalance(memberId) {
      const member = await connection
        .model<UserRecord>(USER_MODEL)
        .findById(memberId)
        .select({ balanceCents: 1 })
        .lean()
        .orFail()
        .exec();
      return member.balanceCents;
    },

    findTransactionRows(memberId, after, limit) {
      return transactions()
        .find({ memberId, type: { $ne: "LATE_FEE" }, ...olderThan(after, "createdAt", "_id") })
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .lean()
        .exec();
    },

    async findLateFeeGroups(memberId, after, limit) {
      const groups = await transactions()
        .aggregate<GroupAggregate>([
          { $match: { memberId, type: "LATE_FEE" } },
          { $sort: { createdAt: -1, _id: -1 } },
          {
            $group: {
              _id: "$cause.id",
              days: { $sum: 1 },
              totalCents: { $sum: "$amountCents" },
              lastAt: { $first: "$createdAt" },
              lastId: { $first: "$_id" },
            },
          },
          { $match: olderThan(after, "lastAt", "lastId") },
          { $sort: { lastAt: -1, lastId: -1 } },
          { $limit: limit },
        ])
        .exec();
      return groups.map(({ _id, ...group }) => ({ borrowingId: _id, ...group }));
    },

    findLateFeeRows(memberId, borrowingId, after, limit) {
      return transactions()
        .find({ memberId, type: "LATE_FEE", "cause.id": borrowingId, ...olderThan(after, "createdAt", "_id") })
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .lean()
        .exec();
    },

    async findTitles(borrowingIds) {
      if (borrowingIds.length === 0) {
        return new Map();
      }
      const rows = await borrowings()
        .find({ _id: { $in: borrowingIds.map((id) => new Types.ObjectId(id)) } })
        .select({ title: 1 })
        .lean()
        .exec();
      return new Map(rows.map((row) => [row._id.toHexString(), row.title]));
    },

    async isLoanOfMember(memberId, borrowingId) {
      return (await borrowings().exists({ _id: borrowingId, memberId })) !== null;
    },
  };
}
