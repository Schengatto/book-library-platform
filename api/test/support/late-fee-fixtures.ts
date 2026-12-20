import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { lateFeeKey } from "#src/modules/wallet/domain/idempotency-keys";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import type { WalletTransactionRecord } from "#src/modules/wallet/infrastructure/wallet-transaction-model";

const LATE_FEE_CENTS = 20;
const FIRST_LATE_DAY = Date.UTC(2027, 3, 1);
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

export async function seedLateFeeRows(
  connection: Connection,
  memberId: string,
  borrowingId: string,
  count: number,
  startingBalanceCents: number,
): Promise<void> {
  const rows: WalletTransactionRecord[] = Array.from({ length: count }, (_, index) => {
    const day = new Date(FIRST_LATE_DAY + index * DAY_MS).toISOString().slice(0, 10);
    return {
      memberId: new Types.ObjectId(memberId),
      type: "LATE_FEE",
      amountCents: -LATE_FEE_CENTS,
      balanceAfterCents: startingBalanceCents - LATE_FEE_CENTS * (index + 1),
      idempotencyKey: lateFeeKey(borrowingId, day),
      cause: { kind: "BORROWING", id: borrowingId, day },
      createdAt: new Date(FIRST_LATE_DAY + index * MINUTE_MS),
    };
  });
  await connection.transaction(async (session) => {
    await createLedgerRepository(connection).insertTransactions(session, rows);
    await connection
      .model(USER_MODEL)
      .updateOne({ _id: memberId }, { $inc: { balanceCents: -LATE_FEE_CENTS * count } }, { session });
  });
}
