import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { Types } from "mongoose";
import { createConfirmPaymentCallback } from "#src/modules/wallet/application/confirm-payment";
import { createCreateTopUp } from "#src/modules/wallet/application/create-top-up";
import { createPayWithMockProvider } from "#src/modules/wallet/application/mock-provider";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { createLogger } from "#src/shared/logging/logger";
import { TEST_WEBHOOK_SECRET, findStoredPayment, signedConfirmation } from "../../test/support/payment-fixtures";
import { eurosToCents } from "../support/euros";
import { memberIdOf } from "../support/member-id";
import type { LibraryWorld } from "../support/world";

function confirmPaymentCallbackOf(world: LibraryWorld) {
  return createConfirmPaymentCallback({
    connection: world.connection,
    businessClock: world.clock,
    realClock: world.clock,
    logger: createLogger("silent"),
    paymentWebhookSecret: TEST_WEBHOOK_SECRET,
  });
}

async function startTopUp(world: LibraryWorld, memberId: string, euros: string): Promise<void> {
  const topUp = await createCreateTopUp({ connection: world.connection, businessClock: world.clock })(
    memberId,
    eurosToCents(euros),
  );
  world.lastPaymentId = topUp.paymentId;
  world.lastPaymentAmountCents = topUp.amountCents;
}

function ledgerOf(world: LibraryWorld, memberId: string) {
  return createLedgerRepository(world.connection).listForMember(new Types.ObjectId(memberId));
}

Given("the member started a top-up of {string} euros", async function (this: LibraryWorld, euros: string) {
  await startTopUp(this, this.memberId, euros);
});

When("{string} tops up {string} euros through the mock provider", async function (this: LibraryWorld, name: string, euros: string) {
  const memberId = memberIdOf(this, name);
  await startTopUp(this, memberId, euros);
  const payWithMockProvider = createPayWithMockProvider({
    connection: this.connection,
    realClock: this.clock,
    paymentWebhookSecret: TEST_WEBHOOK_SECRET,
    confirmPaymentCallback: confirmPaymentCallbackOf(this),
  });
  this.lastOutcomes = (await payWithMockProvider(memberId, this.lastPaymentId)).outcomes;
});

When("the provider confirms the top-up", async function (this: LibraryWorld) {
  const confirmation = signedConfirmation({ paymentId: this.lastPaymentId, amountCents: this.lastPaymentAmountCents }, this.clock.now());
  this.lastOutcomes = [(await confirmPaymentCallbackOf(this)(confirmation)).outcome];
});

Then("the confirmation outcomes are {string}", function (this: LibraryWorld, outcomes: string) {
  assert.deepEqual(this.lastOutcomes, outcomes.split(","));
});

Then("the payment is {word}", async function (this: LibraryWorld, status: string) {
  assert.equal((await findStoredPayment(this.connection, this.lastPaymentId))?.status, status);
});

Then("{string} has {int} top-up rows of {string} euros", async function (this: LibraryWorld, name: string, rowCount: number, euros: string) {
  const rows = (await ledgerOf(this, memberIdOf(this, name))).filter((row) => row.type === "TOP_UP");
  assert.equal(rows.filter((row) => row.amountCents === eurosToCents(euros)).length, rowCount);
});

Then("the member has no ledger rows", async function (this: LibraryWorld) {
  assert.equal((await ledgerOf(this, this.memberId)).length, 0);
});

Then("the member has an account closure row of {string} euros", async function (this: LibraryWorld, euros: string) {
  const closures = (await ledgerOf(this, this.memberId)).filter((row) => row.type === "ACCOUNT_CLOSURE");
  assert.equal(closures.length, 1);
  const closure = closures.at(0);
  assert.ok(closure);
  assert.equal(closure.amountCents, eurosToCents(euros));
  assert.equal(closure.balanceAfterCents, 0);
});
