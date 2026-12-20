import type { ClientSession, Connection } from "mongoose";
import { topUpKey } from "#src/modules/wallet/domain/idempotency-keys";
import { judgeConfirmation, type PaymentOutcome } from "#src/modules/wallet/domain/payment-outcome";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { createPaymentRepository } from "#src/modules/wallet/infrastructure/payment-repository";
import type { ConfirmationBody } from "./confirmation-body";

export type Settlement = PaymentOutcome | "UNKNOWN" | "MISMATCH";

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

  if (!(await payments.closePending(session, paymentId, "SUCCEEDED", now))) {
    return "REPEATED";
  }
  const { memberId } = judgement.payment;
  const balanceAfterCents = await payments.creditActiveMember(session, memberId, amountCents);
  if (balanceAfterCents === null) {
    await payments.markOrphaned(session, paymentId);
    return "ORPHANED";
  }
  await createLedgerRepository(connection).insertTransaction(session, {
    memberId,
    type: "TOP_UP",
    amountCents,
    balanceAfterCents,
    idempotencyKey: topUpKey(paymentId),
    cause: { kind: "PAYMENT", id: paymentId },
    createdAt: now,
  });
  return "CREDITED";
}
