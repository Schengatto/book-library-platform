import assert from "node:assert/strict";
import type { Connection } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";

export async function assertWaitlistConsistent(connection: Connection): Promise<void> {
  const references = await connection.model<ReferenceRecord>(REFERENCE_MODEL).find().lean().exec();
  const waiting = await connection.model<WaitlistEntryRecord>(WAITLIST_MODEL).find({ status: "WAITING" }).lean().exec();
  const active = await connection.model<BorrowingRecord>(BORROWING_MODEL).find({ active: true }).lean().exec();

  for (const reference of references) {
    const waitingOnReference = waiting.filter((entry) => entry.referenceId.equals(reference._id)).length;
    assert.equal(
      reference.waitingCount,
      waitingOnReference,
      `waitingCount of ${reference._id.toHexString()} differs from its WAITING entries`,
    );
  }

  const activeKeys = new Set(active.map((borrowing) => `${borrowing.memberId.toHexString()}:${borrowing.referenceId.toHexString()}`));
  for (const entry of waiting) {
    const key = `${entry.memberId.toHexString()}:${entry.referenceId.toHexString()}`;
    assert.ok(!activeKeys.has(key), `Member ${entry.memberId.toHexString()} waits on a reference it already holds or borrows`);
  }
}
