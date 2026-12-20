import type { ClientSession, Connection } from "mongoose";
import { topUpKey } from "#src/modules/wallet/domain/idempotency-keys";
import { judgeConfirmation, type PaymentOutcome } from "#src/modules/wallet/domain/payment-outcome";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { createPaymentRepository, type PaymentRepository } from "#src/modules/wallet/infrastructure/payment-repository";
import type { ConfirmationBody } from "./confirmation-body";

export type Settlement = PaymentOutcome | "UNKNOWN" | "MISMATCH";

async function closePendingOrFail(
  payments: PaymentRepository,
  session: ClientSession,
  paymentId: string,
  status: "SUCCEEDED" | "ORPHANED",
  now: Date,
): Promise<void> {
  if (!(await payments.closePending(session, paymentId, status, now))) {
    throw new Error("Payment is not pending anymore while closing it");
  }
}

export async function settlePayment(
  connection: Connection,
  session: ClientSession,
  { paymentId, amountCents }: ConfirmationBody,
  now: Date,
): Promise<Settlement> {
  const payments = createPaymentRepository(connection);
  const judgement = judgeConfirmation(await payments.findByPaymentId(session, paymentId), amountCents);
  if (judgement.verdict !== "CREDIT") {
    return judgement.verdict;
  }

  const balanceAfterCents = await payments.creditActiveMember(session, judgement.payment.memberId, amountCents);
  if (balanceAfterCents === null) {
    await closePendingOrFail(payments, session, paymentId, "ORPHANED", now);
    return "ORPHANED";
  }
  await closePendingOrFail(payments, session, paymentId, "SUCCEEDED", now);
  await createLedgerRepository(connection).insertTransaction(session, {
    memberId: judgement.payment.memberId,
    type: "TOP_UP",
    amountCents,
    balanceAfterCents,
    idempotencyKey: topUpKey(paymentId),
    cause: { kind: "PAYMENT", id: paymentId },
    createdAt: now,
  });
  return "CREDITED";
}
