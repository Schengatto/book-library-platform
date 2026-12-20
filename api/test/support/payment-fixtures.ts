import { Types, type Connection } from "mongoose";
import type { PaymentConfirmation } from "#src/modules/wallet/application/confirm-payment";
import { signPaymentConfirmation } from "#src/modules/wallet/application/payment-signature";
import type { PaymentStatus } from "#src/modules/wallet/domain/payment-outcome";
import { PAYMENT_MODEL, type StoredPayment } from "#src/modules/wallet/infrastructure/payment-model";
import { FIXTURE_NOW } from "./circulation-fixtures";

export const TEST_WEBHOOK_SECRET = "test-webhook-secret";

export interface PaymentFixture {
  memberId: string;
  amountCents?: number;
  status?: PaymentStatus;
}

export const newPaymentId = (): string => `pay_${new Types.ObjectId().toHexString()}`;

export async function createPaymentFixture(
  connection: Connection,
  { memberId, amountCents = 2000, status = "PENDING" }: PaymentFixture,
): Promise<string> {
  const paymentId = newPaymentId();
  await connection.model(PAYMENT_MODEL).create({
    paymentId,
    memberId,
    amountCents,
    status,
    createdAt: FIXTURE_NOW,
    succeededAt: status === "SUCCEEDED" ? FIXTURE_NOW : null,
  });
  return paymentId;
}

export function signedConfirmation(body: object | string, signedAt: Date): PaymentConfirmation {
  const rawBody = Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  const timestamp = String(Math.floor(signedAt.getTime() / 1000));
  return { rawBody, timestamp, signature: signPaymentConfirmation(TEST_WEBHOOK_SECRET, timestamp, rawBody) };
}

export const findStoredPayment = (connection: Connection, paymentId: string): Promise<StoredPayment | null> =>
  connection.model(PAYMENT_MODEL).findOne({ paymentId }).lean<StoredPayment>().exec();
