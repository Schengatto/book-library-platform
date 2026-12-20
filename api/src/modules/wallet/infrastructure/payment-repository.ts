import type { ClientSession, Connection, Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { PAYMENT_MODEL, type PaymentRecord, type StoredPayment } from "./payment-model";

export interface PaymentRepository {
  insertPending(input: PaymentRecord): Promise<void>;
  findByPaymentId(session: ClientSession, paymentId: string): Promise<StoredPayment | null>;
  findPendingOfMember(memberId: Types.ObjectId, paymentId: string): Promise<StoredPayment | null>;
  creditActiveMember(session: ClientSession, memberId: Types.ObjectId, amountCents: number): Promise<number | null>;
  closePending(session: ClientSession, paymentId: string, status: "SUCCEEDED" | "ORPHANED", at: Date): Promise<boolean>;
  markOrphaned(session: ClientSession, paymentId: string): Promise<void>;
}

export function createPaymentRepository(connection: Connection): PaymentRepository {
  const payments = () => connection.model<PaymentRecord>(PAYMENT_MODEL);
  const users = () => connection.model<UserRecord>(USER_MODEL);

  return {
    async insertPending(input) {
      await new (payments())(input).save();
    },

    findByPaymentId: (session, paymentId) => payments().findOne({ paymentId }).session(session).lean<StoredPayment>().exec(),

    findPendingOfMember: (memberId, paymentId) =>
      payments().findOne({ paymentId, memberId, status: "PENDING" }).lean<StoredPayment>().exec(),

    async creditActiveMember(session, memberId, amountCents) {
      const member = await users()
        .findOneAndUpdate(
          { _id: memberId, role: "MEMBER", deletedAt: null },
          { $inc: { balanceCents: amountCents } },
          { returnDocument: "after", session, projection: { balanceCents: 1 } },
        )
        .lean<{ balanceCents: number }>()
        .exec();
      return member?.balanceCents ?? null;
    },

    async closePending(session, paymentId, status, at) {
      const result = await payments().updateOne(
        { paymentId, status: "PENDING" },
        { $set: { status, succeededAt: status === "SUCCEEDED" ? at : null } },
        { session },
      );
      return result.modifiedCount === 1;
    },

    async markOrphaned(session, paymentId) {
      await payments().updateOne(
        { paymentId, status: "SUCCEEDED" },
        { $set: { status: "ORPHANED", succeededAt: null } },
        { session },
      );
    },
  };
}
