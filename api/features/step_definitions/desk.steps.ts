import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { createConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import { createRecordReturn } from "#src/modules/circulation/application/record-return";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { AppError } from "#src/shared/errors/app-error";
import { createLogger } from "#src/shared/logging/logger";
import type { LibraryWorld } from "../support/world";

function memberIdOf(world: LibraryWorld, name: string): string {
  const memberId = world.namedMemberIds.get(name);
  assert.ok(memberId, `Unknown member ${name}`);
  return memberId;
}

async function borrowingIdOf(world: LibraryWorld, name: string): Promise<string> {
  const borrowing = await world.connection
    .model<BorrowingRecord>(BORROWING_MODEL)
    .findOne({ memberId: memberIdOf(world, name), referenceId: world.referenceId })
    .lean()
    .exec();
  assert.ok(borrowing, "Expected a borrowing");
  return borrowing._id.toHexString();
}

async function runDeskAction(world: LibraryWorld, action: () => Promise<unknown>): Promise<void> {
  world.lastError = null;
  try {
    await action();
  } catch (error) {
    world.lastError = error;
  }
}

async function confirmPickupOf(world: LibraryWorld, name: string): Promise<void> {
  const borrowingId = await borrowingIdOf(world, name);
  await runDeskAction(world, () =>
    createConfirmPickup({ connection: world.connection, businessClock: world.clock })(borrowingId),
  );
}

When("the librarian confirms the pickup of the hold of {string}", async function (this: LibraryWorld, name: string) {
  await confirmPickupOf(this, name);
});

Given("the librarian confirmed the pickup of the hold of {string}", async function (this: LibraryWorld, name: string) {
  await confirmPickupOf(this, name);
  assert.equal(this.lastError, null);
});

When("the librarian records the return of the loan of {string}", async function (this: LibraryWorld, name: string) {
  const borrowingId = await borrowingIdOf(this, name);
  await runDeskAction(this, () =>
    createRecordReturn({ connection: this.connection, businessClock: this.clock, logger: createLogger("silent") })(borrowingId),
  );
});

Then("the desk action is accepted", function (this: LibraryWorld) {
  assert.equal(this.lastError, null);
});

Then("the desk action is refused with {string}", function (this: LibraryWorld, code: string) {
  assert.ok(this.lastError instanceof AppError, "Expected an AppError");
  assert.equal(this.lastError.code, code);
});

Then("the loan of {string} is due on {word}", async function (this: LibraryWorld, name: string, day: string) {
  const borrowing = await this.connection
    .model<BorrowingRecord>(BORROWING_MODEL)
    .findOne({ memberId: memberIdOf(this, name), referenceId: this.referenceId })
    .lean()
    .exec();
  assert.ok(borrowing, "Expected a borrowing");
  assert.equal(borrowing.status, "ON_LOAN");
  assert.equal(borrowing.dueDate, day);
});

Then("{string} has {int} commitments", async function (this: LibraryWorld, name: string, commitments: number) {
  const member = await this.connection
    .model<UserRecord>(USER_MODEL)
    .findById(memberIdOf(this, name))
    .lean()
    .exec();
  assert.equal(member?.commitments, commitments);
});
