import type { ClientSession, Connection, Types } from "mongoose";
import { WALLET_TRANSACTION_MODEL, type WalletTransactionRecord } from "./wallet-transaction-model";

export type StoredWalletTransaction = WalletTransactionRecord & { _id: Types.ObjectId };

export interface LedgerRepository {
  insertTransaction(session: ClientSession, input: WalletTransactionRecord): Promise<StoredWalletTransaction>;
  insertTransactions(session: ClientSession, inputs: WalletTransactionRecord[]): Promise<void>;
  listForMember(memberId: Types.ObjectId): Promise<StoredWalletTransaction[]>;
}

export function createLedgerRepository(connection: Connection): LedgerRepository {
  const transactions = () => connection.model<WalletTransactionRecord>(WALLET_TRANSACTION_MODEL);

  return {
    async insertTransaction(session, input) {
      const Transaction = transactions();
      const saved = await new Transaction(input).save({ session });
      return saved.toObject();
    },

    async insertTransactions(session, inputs) {
      await transactions().insertMany(inputs, { session });
    },

    listForMember(memberId) {
      return transactions().find({ memberId }).sort({ createdAt: 1, _id: 1 }).lean().exec();
    },
  };
}
