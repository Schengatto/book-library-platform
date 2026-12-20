import assert from "node:assert/strict";
import { Given, When } from "@cucumber/cucumber";
import { createLateFeeJobs } from "#src/jobs/late-fee-job";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import { createPlaceHold } from "#src/modules/circulation/application/place-hold";
import { createLogger } from "#src/shared/logging/logger";
import { eurosToCents } from "../support/euros";
import type { LibraryWorld } from "../support/world";

const REFERENCE_DETAILS = { title: "Dune", author: "Frank Herbert" };

function memberIdOf(world: LibraryWorld, name: string): string {
  const memberId = world.namedMemberIds.get(name);
  assert.ok(memberId, `Unknown member ${name}`);
  return memberId;
}

async function placeHoldOfMember(world: LibraryWorld, name: string): Promise<void> {
  world.lastError = null;
  try {
    await createPlaceHold({ connection: world.connection, businessClock: world.clock, logger: createLogger("silent") })(
      memberIdOf(world, name),
      world.referenceId,
    );
  } catch (error) {
    world.lastError = error;
  }
}

function lateFeeJobs(world: LibraryWorld) {
  return createLateFeeJobs({
    connection: world.connection,
    businessClock: world.clock,
    logger: createLogger("silent"),
  });
}

Given(
  "the reference {string} has {int} copies and a retail price of {string} euros",
  async function (this: LibraryWorld, isbn: string, copies: number, euros: string) {
    const reference = await this.connection.model(REFERENCE_MODEL).create({
      isbn,
      ...REFERENCE_DETAILS,
      copies,
      committed: 0,
      retailPriceCents: eurosToCents(euros),
      ...deriveSearchFields({ isbn, ...REFERENCE_DETAILS }),
    });
    this.referenceId = reference.id as string;
  },
);

Given("{string} holds the reference", async function (this: LibraryWorld, name: string) {
  await placeHoldOfMember(this, name);
  assert.equal(this.lastError, null);
});

When("{string} places a hold on the reference", async function (this: LibraryWorld, name: string) {
  await placeHoldOfMember(this, name);
});

When("the retail price of the reference becomes {string} euros", async function (this: LibraryWorld, euros: string) {
  await this.connection
    .model(REFERENCE_MODEL)
    .updateOne({ _id: this.referenceId }, { $set: { retailPriceCents: eurosToCents(euros) } });
});

When("the late fee job runs", async function (this: LibraryWorld) {
  await lateFeeJobs(this).reconcileOverdueLoans();
});

When("the purchase job runs", async function (this: LibraryWorld) {
  await lateFeeJobs(this).purchaseDueLoans();
});
