import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { Types } from "mongoose";
import { createAccountsService } from "#src/modules/accounts/service";
import { hashPassword } from "#src/modules/auth/password-hasher";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { createLogger } from "#src/shared/logging/logger";
import { memberIdOf } from "../support/member-id";
import type { LibraryWorld } from "../support/world";

const MEMBER_PASSWORD = "correct horse battery staple";

function entriesOf(world: LibraryWorld, name: string) {
  return world.connection
    .model<WaitlistEntryRecord & { _id: Types.ObjectId }>(WAITLIST_MODEL)
    .find({ memberId: new Types.ObjectId(memberIdOf(world, name)) })
    .lean()
    .exec();
}

Given("{string} has a password", async function (this: LibraryWorld, name: string) {
  await this.connection
    .model(USER_MODEL)
    .updateOne({ _id: memberIdOf(this, name) }, { $set: { passwordHash: await hashPassword(MEMBER_PASSWORD) } });
});

When("{string} deletes the account", async function (this: LibraryWorld, name: string) {
  this.lastError = null;
  try {
    await createAccountsService({
      connection: this.connection,
      businessClock: this.clock,
      logger: createLogger("silent"),
    }).deleteAccount(memberIdOf(this, name), MEMBER_PASSWORD);
  } catch (error) {
    this.lastError = error;
  }
});

Then(
  "{string} has {int} waitlist entries, all {string}",
  async function (this: LibraryWorld, name: string, count: number, status: string) {
    const entries = await entriesOf(this, name);
    assert.equal(entries.length, count);
    assert.ok(entries.every((entry) => entry.status === status));
  },
);

Then("no reference has members waiting", async function (this: LibraryWorld) {
  assert.equal(await this.connection.model(REFERENCE_MODEL).countDocuments({ waitingCount: { $ne: 0 } }), 0);
});

Then("the waitlist entry of {string} is closed at the business time", async function (this: LibraryWorld, name: string) {
  const [entry] = await entriesOf(this, name);
  assert.equal(entry?.closedAt?.toISOString(), this.clock.now().toISOString());
});

Then("a waitlist-cancelled email is queued for {string}", async function (this: LibraryWorld, name: string) {
  const [entry] = await entriesOf(this, name);
  assert.ok(entry, `Expected a waitlist entry of ${name}`);
  const row = await this.connection
    .model<OutboxRecord>(OUTBOX_MODEL)
    .findOne({ eventKey: `waitlist-cancelled:${entry._id.toHexString()}` })
    .lean()
    .exec();
  assert.ok(row, `Expected a waitlist-cancelled outbox row for ${name}`);
  assert.equal(row.event, "WaitlistCancelled");
  assert.equal(row.status, "PENDING");
  assert.equal(row.to, `${name}@example.com`);
  assert.deepEqual(row.data, { title: entry.title, author: entry.author });
});
