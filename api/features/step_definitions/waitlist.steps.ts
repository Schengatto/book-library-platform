import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { Types } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createJoinWaitlist } from "#src/modules/circulation/application/join-waitlist";
import { createSweepWaitlist } from "#src/modules/circulation/application/sweep-waitlist";
import { holdExpiry } from "#src/modules/circulation/domain/loan-dates";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { createWaitlistReads } from "#src/modules/circulation/infrastructure/waitlist-reads";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { AppError } from "#src/shared/errors/app-error";
import { createLogger } from "#src/shared/logging/logger";
import { memberIdOf } from "../support/member-id";
import type { LibraryWorld } from "../support/world";

async function findEntry(world: LibraryWorld, name: string): Promise<WaitlistEntryRecord & { _id: Types.ObjectId }> {
  const entry = await world.connection
    .model<WaitlistEntryRecord & { _id: Types.ObjectId }>(WAITLIST_MODEL)
    .findOne({ memberId: new Types.ObjectId(memberIdOf(world, name)), referenceId: new Types.ObjectId(world.referenceId) })
    .lean()
    .exec();
  assert.ok(entry, `Expected a waitlist entry of ${name}`);
  return entry;
}

function readReference(world: LibraryWorld): Promise<ReferenceRecord> {
  return world.connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(world.referenceId).lean().orFail().exec();
}

Given("{string} already has {int} commitments", async function (this: LibraryWorld, name: string, commitments: number) {
  await this.connection.model(USER_MODEL).updateOne({ _id: memberIdOf(this, name) }, { $set: { commitments } });
});

When("{string} joins the waitlist", async function (this: LibraryWorld, name: string) {
  this.lastError = null;
  try {
    await createJoinWaitlist({ connection: this.connection, businessClock: this.clock })(
      memberIdOf(this, name),
      this.referenceId,
    );
  } catch (error) {
    this.lastError = error;
  }
});

When("the waitlist sweep runs", async function (this: LibraryWorld) {
  await createSweepWaitlist({ connection: this.connection, businessClock: this.clock, logger: createLogger("silent") })();
});

Then("the join is accepted", function (this: LibraryWorld) {
  assert.equal(this.lastError, null);
});

Then("the join is refused with {string}", function (this: LibraryWorld, code: string) {
  assert.ok(this.lastError instanceof AppError, "Expected an AppError");
  assert.equal(this.lastError.code, code);
});

Then(
  "{string} has a hold from the waitlist that expires 48 hours later",
  async function (this: LibraryWorld, name: string) {
    const borrowing = await this.connection
      .model<BorrowingRecord>(BORROWING_MODEL)
      .findOne({ memberId: memberIdOf(this, name), referenceId: this.referenceId, active: true })
      .lean()
      .exec();
    assert.ok(borrowing, `Expected an active hold of ${name}`);
    assert.equal(borrowing.status, "HELD");
    assert.equal(borrowing.source, "WAITLIST");
    assert.equal(borrowing.holdExpiresAt.toISOString(), holdExpiry(this.clock.now()).toISOString());
  },
);

Then("a hold-ready email is queued for {string}", async function (this: LibraryWorld, name: string) {
  const row = await this.connection
    .model<OutboxRecord>(OUTBOX_MODEL)
    .findOne({ userId: memberIdOf(this, name), template: "hold-ready" })
    .lean()
    .exec();
  assert.ok(row, `Expected a hold-ready outbox row for ${name}`);
  assert.equal(row.status, "PENDING");
});

Then("the waitlist entry of {string} is {string}", async function (this: LibraryWorld, name: string, status: string) {
  assert.equal((await findEntry(this, name)).status, status);
});

Then("{string} waits at position {int}", async function (this: LibraryWorld, name: string, position: number) {
  const entry = await findEntry(this, name);
  assert.equal(await createWaitlistReads(this.connection).positionOf(null, entry), position);
});

Then("the reference has {int} members waiting", async function (this: LibraryWorld, waiting: number) {
  assert.equal((await readReference(this)).waitingCount, waiting);
});

Then("the reference has {int} free copies", async function (this: LibraryWorld, free: number) {
  const reference = await readReference(this);
  assert.equal(reference.copies - reference.committed, free);
});
