import { Schema, type Types } from "mongoose";
import {
  CAUSE_KINDS,
  TRANSACTION_TYPES,
  type TransactionCause,
  type TransactionType,
} from "#src/modules/wallet/domain/transaction-types";

export const WALLET_TRANSACTION_MODEL = "WalletTransaction";

export interface WalletTransactionRecord {
  memberId: Types.ObjectId;
  type: TransactionType;
  amountCents: number;
  balanceAfterCents: number;
  idempotencyKey: string;
  cause: TransactionCause;
  createdAt: Date;
}

const causeDefinition = {
  kind: { type: String, enum: CAUSE_KINDS, required: true },
  id: { type: String, required: true },
  day: { type: String },
};

const walletTransactionDefinition = {
  memberId: { type: Schema.Types.ObjectId, required: true },
  type: { type: String, enum: TRANSACTION_TYPES, required: true },
  amountCents: { type: Number, required: true },
  balanceAfterCents: { type: Number, required: true },
  idempotencyKey: { type: String, required: true },
  cause: { type: new Schema(causeDefinition, { _id: false }), required: true },
  createdAt: { type: Date, required: true },
};

export const walletTransactionSchema = new Schema<WalletTransactionRecord>(walletTransactionDefinition, {
  autoIndex: false,
  timestamps: false,
  collection: "walletTransactions",
});

walletTransactionSchema.index({ idempotencyKey: 1 }, { unique: true });
walletTransactionSchema.index({ memberId: 1, createdAt: -1 });
