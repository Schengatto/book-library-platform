import assert from "node:assert/strict";
import { Types, type ClientSession, type Connection } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { lateFeeKey, topUpKey } from "#src/modules/wallet/domain/idempotency-keys";
import type { TransactionCause, TransactionType } from "#src/modules/wallet/domain/transaction-types";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";

const FUNDING_DAY = "2027-01-01";

interface FundingEntry {
  type: TransactionType;
  idempotencyKey: string;
  cause: TransactionCause;
}

function buildFundingEntry(amountCents: number): FundingEntry {
  const fixtureId = new Types.ObjectId().toHexString();
  if (amountCents > 0) {
    return { type: "TOP_UP", idempotencyKey: topUpKey(fixtureId), cause: { kind: "PAYMENT", id: fixtureId } };
  }
  return {
    type: "LATE_FEE",
    idempotencyKey: lateFeeKey(fixtureId, FUNDING_DAY),
    cause: { kind: "BORROWING", id: fixtureId, day: FUNDING_DAY },
  };
}

async function moveBalance(
  connection: Connection,
  session: ClientSession,
  memberId: Types.ObjectId,
  amountCents: number,
): Promise<number> {
  const member = await connection
    .model<UserRecord>(USER_MODEL)
    .findByIdAndUpdate(memberId, { $inc: { balanceCents: amountCents } }, { returnDocument: "after", session })
    .lean()
    .exec();
  assert.ok(member, "Member not found");
  return member.balanceCents;
}

export async function fundMember(
  connection: Connection,
  memberId: string | Types.ObjectId,
  amountCents: number,
  createdAt: Date,
): Promise<void> {
  if (amountCents === 0) {
    return;
  }
  const memberObjectId = new Types.ObjectId(memberId);
  const entry = buildFundingEntry(amountCents);
  await connection.transaction(async (session) => {
    const balanceAfterCents = await moveBalance(connection, session, memberObjectId, amountCents);
    await createLedgerRepository(connection).insertTransaction(session, {
      memberId: memberObjectId,
      amountCents,
      balanceAfterCents,
      createdAt,
      ...entry,
    });
  });
}
