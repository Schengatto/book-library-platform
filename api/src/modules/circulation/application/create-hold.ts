import type { ClientSession, Connection, Types } from "mongoose";
import type { BorrowingSource } from "#src/modules/circulation/domain/borrowing-status";
import { holdExpiry } from "#src/modules/circulation/domain/loan-dates";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { writeHoldPlaced } from "#src/modules/circulation/infrastructure/circulation-events";
import { createHoldRepository, type HoldRepository } from "#src/modules/circulation/infrastructure/hold-repository";
import { HOLD_FEE_CENTS } from "#src/modules/wallet/domain/fees";
import { holdFeeKey } from "#src/modules/wallet/domain/idempotency-keys";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { isDuplicateKeyError } from "#src/shared/db/duplicate-key";
import { closeWaitingEntry } from "./close-waiting-entry";
import { HoldRefused } from "./hold-refused";

export interface CreateHoldInput {
  memberId: Types.ObjectId;
  referenceId: Types.ObjectId;
  source: BorrowingSource;
  now: Date;
}

async function explainCopyMiss(
  holds: HoldRepository,
  session: ClientSession,
  memberId: Types.ObjectId,
  referenceId: Types.ObjectId,
): Promise<HoldRefused> {
  if (!(await holds.referenceExists(session, referenceId))) {
    return new HoldRefused({ reason: "REFERENCE_NOT_FOUND" });
  }
  const alreadyHeld = await holds.findActiveBorrowing(memberId, referenceId, session);
  return new HoldRefused({ reason: alreadyHeld ? "ALREADY_HAS_REFERENCE" : "NO_FREE_COPY" });
}

export async function createHold(
  connection: Connection,
  session: ClientSession,
  { memberId, referenceId, source, now }: CreateHoldInput,
): Promise<StoredBorrowing> {
  const holds = createHoldRepository(connection);

  const member = await holds.chargeMemberForHold(session, memberId);
  if (!member) {
    throw new HoldRefused({ reason: "MEMBER_NOT_ELIGIBLE", standing: await holds.findMemberStanding(session, memberId) });
  }
  if (member.email === null) {
    throw new Error("A member without an email cannot place a hold");
  }

  const reference = await holds.commitCopy(session, referenceId);
  if (!reference) {
    throw await explainCopyMiss(holds, session, memberId, referenceId);
  }

  const borrowing = await holds
    .insertBorrowing(session, {
      memberId,
      referenceId,
      isbn: reference.isbn,
      title: reference.title,
      author: reference.author,
      status: "HELD",
      active: true,
      source,
      heldAt: now,
      holdExpiresAt: holdExpiry(now),
      pickedUpAt: null,
      dueDate: null,
      closedAt: null,
      retailPriceCents: null,
      purchaseDay: null,
      lateDaysPosted: 0,
      lateFeesCents: 0,
      dueSoonQueued: false,
      overdueQueued: false,
    })
    .catch((error: unknown) => {
      throw isDuplicateKeyError(error) ? new HoldRefused({ reason: "ALREADY_HAS_REFERENCE" }) : error;
    });

  await createLedgerRepository(connection).insertTransaction(session, {
    memberId,
    type: "HOLD_FEE",
    amountCents: -HOLD_FEE_CENTS,
    balanceAfterCents: member.balanceCents,
    idempotencyKey: holdFeeKey(borrowing._id.toHexString()),
    cause: { kind: "BORROWING", id: borrowing._id.toHexString() },
    createdAt: now,
  });
  await closeWaitingEntry(connection, session, { memberId, referenceId, source, now });
  await writeHoldPlaced(connection, session, borrowing, member.email, now);
  return borrowing;
}
