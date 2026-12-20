import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import { createCancelHold } from "#src/modules/circulation/application/cancel-hold";
import { createPlaceHold } from "#src/modules/circulation/application/place-hold";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { AppError } from "#src/shared/errors/app-error";
import { createLogger } from "#src/shared/logging/logger";
import { fundMember } from "../../test/support/fund-member";
import { eurosToCents } from "../support/euros";
import type { LibraryWorld } from "../support/world";

const REFERENCE_DETAILS = { title: "Harry Potter and the Philosopher's Stone", author: "J.K. Rowling" };

function memberIdOf(world: LibraryWorld, name: string): string {
  const memberId = world.namedMemberIds.get(name);
  assert.ok(memberId, `Unknown member ${name}`);
  return memberId;
}

Given(
  "the member {string} has a balance of {string} euros",
  async function (this: LibraryWorld, name: string, euros: string) {
    const member = await this.connection
      .model(USER_MODEL)
      .create({ role: "MEMBER", email: `${name}@example.com`, passwordHash: null, commitments: 0, balanceCents: 0 });
    const memberId = member.id as string;
    this.namedMemberIds.set(name, memberId);
    await fundMember(this.connection, memberId, eurosToCents(euros), this.clock.now());
  },
);

Given("{string} placed a hold on {string}", async function (this: LibraryWorld, name: string, isbn: string) {
  const reference = await this.connection
    .model(REFERENCE_MODEL)
    .create({ isbn, ...REFERENCE_DETAILS, copies: 1, committed: 0, ...deriveSearchFields({ isbn, ...REFERENCE_DETAILS }) });
  this.referenceId = reference.id as string;
  await createPlaceHold({ connection: this.connection, businessClock: this.clock, logger: createLogger("silent") })(
    memberIdOf(this, name),
    this.referenceId,
  );
});

When("{string} cancels the hold", async function (this: LibraryWorld, name: string) {
  const memberId = memberIdOf(this, name);
  const borrowing = await this.connection
    .model<BorrowingRecord>(BORROWING_MODEL)
    .findOne({ memberId, referenceId: this.referenceId })
    .lean()
    .exec();
  assert.ok(borrowing, "Expected a borrowing");
  this.lastError = null;
  try {
    await createCancelHold({ connection: this.connection, businessClock: this.clock })(memberId, borrowing._id.toHexString());
  } catch (error) {
    this.lastError = error;
  }
});

Then("the cancel is refused with {string}", function (this: LibraryWorld, code: string) {
  assert.ok(this.lastError instanceof AppError, "Expected an AppError");
  assert.equal(this.lastError.code, code);
});

Then("the balance of {string} is {string} euros", async function (this: LibraryWorld, name: string, euros: string) {
  const member = await this.connection
    .model<UserRecord>(USER_MODEL)
    .findById(memberIdOf(this, name))
    .lean()
    .exec();
  assert.equal(member?.balanceCents, eurosToCents(euros));
});
