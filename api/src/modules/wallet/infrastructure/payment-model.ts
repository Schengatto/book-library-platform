import { Schema, type Types } from "mongoose";
import { PAYMENT_STATUSES, type PaymentStatus } from "#src/modules/wallet/domain/payment-outcome";

export const PAYMENT_MODEL = "Payment";

export interface PaymentRecord {
  paymentId: string;
  memberId: Types.ObjectId;
  amountCents: number;
  status: PaymentStatus;
  createdAt: Date;
  succeededAt: Date | null;
}

export type StoredPayment = PaymentRecord & { _id: Types.ObjectId };

const paymentDefinition = {
  paymentId: { type: String, required: true },
  memberId: { type: Schema.Types.ObjectId, required: true },
  amountCents: { type: Number, required: true },
  status: { type: String, enum: PAYMENT_STATUSES, required: true },
  createdAt: { type: Date, required: true },
  succeededAt: { type: Date, default: null },
};

export const paymentSchema = new Schema<PaymentRecord>(paymentDefinition, {
  autoIndex: false,
  timestamps: false,
  collection: "payments",
});

paymentSchema.index({ paymentId: 1 }, { unique: true });
