import assert from "node:assert/strict";
import type { Connection } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";

export async function expectLedgerConsistent(connection: Connection): Promise<void> {
  const ledger = createLedgerRepository(connection);
  const members = await connection.model<UserRecord>(USER_MODEL).find().lean().exec();
  for (const member of members) {
    const transactions = await ledger.listForMember(member._id);
    const ledgerSumCents = transactions.reduce((sum, transaction) => sum + transaction.amountCents, 0);
    assert.equal(member.balanceCents, ledgerSumCents, `Balance cache of ${member._id.toHexString()} differs from the ledger sum`);
    const lastTransaction = transactions.at(-1);
    if (lastTransaction) {
      assert.equal(member.balanceCents, lastTransaction.balanceAfterCents, `Balance cache of ${member._id.toHexString()} differs from the last balanceAfterCents`);
    }
  }
}
