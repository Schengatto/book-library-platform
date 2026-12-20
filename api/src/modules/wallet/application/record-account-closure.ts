import type { ClientSession, Types } from "mongoose";
import { closureKey } from "#src/modules/wallet/domain/idempotency-keys";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import type { LateFeeDependencies } from "./late-fee-dependencies";

export async function recordAccountClosure(
  { connection, logger }: LateFeeDependencies,
  session: ClientSession,
  memberId: Types.ObjectId,
  forfeitedCents: number,
  now: Date,
): Promise<void> {
  if (forfeitedCents <= 0) {
    return;
  }
  const userId = memberId.toHexString();
  await createLedgerRepository(connection).insertTransaction(session, {
    memberId,
    type: "ACCOUNT_CLOSURE",
    amountCents: -forfeitedCents,
    balanceAfterCents: 0,
    idempotencyKey: closureKey(userId),
    cause: { kind: "USER", id: userId },
    createdAt: now,
  });
  logger.info({ memberId: userId, forfeitedCents }, "AccountClosureRecorded");
}
