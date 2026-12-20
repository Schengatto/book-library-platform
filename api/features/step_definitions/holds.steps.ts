import assert from "node:assert/strict";
import { Then, When } from "@cucumber/cucumber";
import { Types } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createPlaceHold } from "#src/modules/circulation/application/place-hold";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import {
  WALLET_TRANSACTION_MODEL,
  type WalletTransactionRecord,
} from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import { AppError } from "#src/shared/errors/app-error";
import { createLogger } from "#src/shared/logging/logger";
import type { LibraryWorld } from "../support/world";

async function placeHoldOf(world: LibraryWorld, referenceId: string): Promise<void> {
  world.lastError = null;
  try {
    await createPlaceHold({ connection: world.connection, businessClock: world.clock, logger: createLogger("silent") })(
      world.memberId,
      referenceId,
    );
  } catch (error) {
    world.lastError = error;
  }
}

async function findOnlyBorrowing(world: LibraryWorld) {
  const borrowings = await world.connection
    .model<BorrowingRecord>(BORROWING_MODEL)
    .find({ memberId: world.memberId })
    .lean()
    .exec();
  const [borrowing] = borrowings;
  assert.ok(borrowing && borrowings.length === 1, "Expected exactly one borrowing");
  return borrowing;
}

function expectRefusal(world: LibraryWorld, code: string): AppError {
  assert.ok(world.lastError instanceof AppError, "Expected an AppError");
  assert.equal(world.lastError.code, code);
  return world.lastError;
}

When("the member places a hold on the reference", async function (this: LibraryWorld) {
  await placeHoldOf(this, this.referenceId);
});

When("the member places a hold on an unknown reference", async function (this: LibraryWorld) {
  await placeHoldOf(this, new Types.ObjectId().toHexString());
});

Then("the hold is accepted", function (this: LibraryWorld) {
  assert.equal(this.lastError, null);
});

Then("the hold is refused with {string}", function (this: LibraryWorld, code: string) {
  expectRefusal(this, code);
});

Then(
  "the hold is refused with {string} and reason {string}",
  function (this: LibraryWorld, code: string, reason: string) {
    assert.deepEqual(expectRefusal(this, code).details, { reason });
  },
);

Then("the member now has {int} commitments", async function (this: LibraryWorld, commitments: number) {
  const member = await this.connection.model<UserRecord>(USER_MODEL).findById(this.memberId).lean().exec();
  assert.equal(member?.commitments, commitments);
});

Then("the reference has {int} committed copies", async function (this: LibraryWorld, committed: number) {
  const reference = await this.connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(this.referenceId).lean().exec();
  assert.equal(reference?.committed, committed);
});

Then("the hold fee row has balance after {int} cents", async function (this: LibraryWorld, balanceAfterCents: number) {
  const borrowing = await findOnlyBorrowing(this);
  const feeRows = await this.connection
    .model<WalletTransactionRecord>(WALLET_TRANSACTION_MODEL)
    .find({ memberId: this.memberId, type: "HOLD_FEE" })
    .lean()
    .exec();
  const [feeRow] = feeRows;
  assert.ok(feeRow && feeRows.length === 1, "Expected exactly one hold fee row");
  assert.equal(feeRow.amountCents, -300);
  assert.equal(feeRow.balanceAfterCents, balanceAfterCents);
  assert.equal(feeRow.idempotencyKey, `hold-fee:${borrowing._id.toHexString()}`);
});

Then("the hold ready email is pending with the book and the expiry", async function (this: LibraryWorld) {
  const borrowing = await findOnlyBorrowing(this);
  const row = await this.connection
    .model<OutboxRecord>(OUTBOX_MODEL)
    .findOne({ eventKey: `hold-ready:${borrowing._id.toHexString()}` })
    .lean()
    .exec();
  assert.ok(row, "Expected an outbox row");
  assert.equal(row.status, "PENDING");
  assert.equal(row.template, "hold-ready");
  assert.deepEqual(row.data, {
    title: borrowing.title,
    author: borrowing.author,
    holdExpiresAt: borrowing.holdExpiresAt.toISOString(),
  });
});
