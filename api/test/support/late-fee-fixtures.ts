import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { lateFeeKey } from "#src/modules/wallet/domain/idempotency-keys";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import type { WalletTransactionRecord } from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import { addDays } from "#src/shared/brussels-time";

const LATE_FEE_CENTS = 20;
const FIRST_LATE_DAY = "2027-04-01";
const FIRST_LATE_INSTANT = Date.UTC(2027, 3, 1);
const MINUTE_MS = 60_000;

const minuteByMinute = (index: number): Date => new Date(FIRST_LATE_INSTANT + index * MINUTE_MS);

export async function seedLateFeeRows(
  connection: Connection,
  memberId: string,
  borrowingId: string,
  count: number,
  startingBalanceCents: number,
  createdAtOf: (index: number) => Date = minuteByMinute,
): Promise<void> {
  const rows: WalletTransactionRecord[] = Array.from({ length: count }, (_, index) => {
    const day = addDays(FIRST_LATE_DAY, index);
    return {
      memberId: new Types.ObjectId(memberId),
      type: "LATE_FEE",
      amountCents: -LATE_FEE_CENTS,
      balanceAfterCents: startingBalanceCents - LATE_FEE_CENTS * (index + 1),
      idempotencyKey: lateFeeKey(borrowingId, day),
      cause: { kind: "BORROWING", id: borrowingId, day },
      createdAt: createdAtOf(index),
    };
  });
  await connection.transaction(async (session) => {
    await createLedgerRepository(connection).insertTransactions(session, rows);
    await connection
      .model(USER_MODEL)
      .updateOne({ _id: memberId }, { $inc: { balanceCents: -LATE_FEE_CENTS * count } }, { session });
  });
}
