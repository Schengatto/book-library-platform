import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { createAccountsService } from "#src/modules/accounts/service";
import { hashPassword } from "#src/modules/auth/password-hasher";
import { PASSWORD_RESET_MODEL } from "#src/modules/auth/password-reset-model";
import { createAuthService } from "#src/modules/auth/service";
import { SESSION_MODEL } from "#src/modules/auth/session-model";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { AppError } from "#src/shared/errors/app-error";
import { createLogger } from "#src/shared/logging/logger";
import { fundMember } from "../../test/support/fund-member";
import { eurosToCents } from "../support/euros";
import type { LibraryWorld } from "../support/world";

const MEMBER_EMAIL = "dora@example.com";
const MEMBER_PASSWORD = "correct horse battery staple";

async function findMember(world: LibraryWorld): Promise<UserRecord> {
  const member = await world.connection.model<UserRecord>(USER_MODEL).findById(world.memberId).lean().exec();
  assert.ok(member, "Member not found");
  return member;
}

function countSessions(world: LibraryWorld): Promise<number> {
  return world.connection.model(SESSION_MODEL).countDocuments({ userId: world.memberId });
}

Given("an empty library", async function (this: LibraryWorld) {
  assert.equal(await this.connection.model(USER_MODEL).countDocuments(), 0);
});

Given(
  "a member with {int} commitments and a balance of {string} euros",
  async function (this: LibraryWorld, commitments: number, euros: string) {
    const member = await this.connection.model(USER_MODEL).create({
      role: "MEMBER",
      email: MEMBER_EMAIL,
      passwordHash: await hashPassword(MEMBER_PASSWORD),
      commitments,
      balanceCents: 0,
    });
    this.memberId = member.id as string;
    this.memberCommitments = commitments;
    this.memberBalanceCents = eurosToCents(euros);
    await fundMember(this.connection, this.memberId, this.memberBalanceCents, this.clock.now());
    const expiresAt = new Date(this.clock.now().getTime() + 3_600_000);
    await this.connection.model(SESSION_MODEL).create({
      tokenHash: "a".repeat(64),
      userId: member._id,
      expiresAt,
      lastSeenAt: this.clock.now(),
    });
    await this.connection.model(PASSWORD_RESET_MODEL).create({
      tokenHash: "b".repeat(64),
      userId: member._id,
      expiresAt,
    });
  },
);

When("the member deletes the account with the right password", async function (this: LibraryWorld) {
  this.lastError = null;
  try {
    await createAccountsService({ connection: this.connection, businessClock: this.clock, logger: createLogger("silent") }).deleteAccount(
      this.memberId,
      MEMBER_PASSWORD,
    );
  } catch (error) {
    this.lastError = error;
  }
});

Then("the deletion is accepted", function (this: LibraryWorld) {
  assert.equal(this.lastError, null);
});

Then(
  "the deletion is refused with {string} and commitments {int}",
  function (this: LibraryWorld, code: string, commitments: number) {
    assert.ok(this.lastError instanceof AppError, "Expected an AppError");
    assert.equal(this.lastError.code, code);
    assert.deepEqual(this.lastError.details, { commitments });
  },
);

Then(
  "the deletion is refused with {string} and amount to top up {int} cents",
  function (this: LibraryWorld, code: string, amountToTopUpCents: number) {
    assert.ok(this.lastError instanceof AppError, "Expected an AppError");
    assert.equal(this.lastError.code, code);
    assert.deepEqual(this.lastError.details, { amountToTopUpCents });
  },
);

Then("the member has no email and no password", async function (this: LibraryWorld) {
  const member = await findMember(this);
  assert.equal(member.email, null);
  assert.equal(member.passwordHash, null);
});

Then("the member is marked as deleted", async function (this: LibraryWorld) {
  assert.deepEqual((await findMember(this)).deletedAt, this.clock.now());
});

Then("the member has no session", async function (this: LibraryWorld) {
  assert.equal(await countSessions(this), 0);
});

Then("the member has no password reset", async function (this: LibraryWorld) {
  const resets = await this.connection.model(PASSWORD_RESET_MODEL).countDocuments({ userId: this.memberId });
  assert.equal(resets, 0);
});

Then("the stored balance is {int} cents", async function (this: LibraryWorld, balanceCents: number) {
  assert.equal((await findMember(this)).balanceCents, balanceCents);
});

Then("the member is unchanged", async function (this: LibraryWorld) {
  const member = await findMember(this);
  assert.equal(member.email, MEMBER_EMAIL);
  assert.notEqual(member.passwordHash, null);
  assert.equal(member.deletedAt, null);
  assert.equal(member.balanceCents, this.memberBalanceCents);
  assert.equal(member.commitments, this.memberCommitments);
  assert.equal(await countSessions(this), 1);
});

Then("the same email can sign up again", async function (this: LibraryWorld) {
  const authService = createAuthService({ connection: this.connection, realClock: this.clock });
  const { user } = await authService.signUp(MEMBER_EMAIL, MEMBER_PASSWORD);
  assert.equal(user.email, MEMBER_EMAIL);
});
