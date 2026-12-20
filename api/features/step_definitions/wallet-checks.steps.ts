import assert from "node:assert/strict";
import { Then } from "@cucumber/cucumber";
import { Types } from "mongoose";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import { eurosToCents } from "../support/euros";
import type { LibraryWorld } from "../support/world";

function memberIdOf(world: LibraryWorld, name: string): string {
  const memberId = world.namedMemberIds.get(name);
  assert.ok(memberId, `Unknown member ${name}`);
  return memberId;
}

async function lateFeeRowsOf(world: LibraryWorld, name: string) {
  const rows = await createLedgerRepository(world.connection).listForMember(new Types.ObjectId(memberIdOf(world, name)));
  return rows.filter((row) => row.type === "LATE_FEE");
}

Then("{string} has {int} late fee rows", async function (this: LibraryWorld, name: string, rowCount: number) {
  assert.equal((await lateFeeRowsOf(this, name)).length, rowCount);
});

Then(
  "{string} has {int} late fee rows of {string} euros",
  async function (this: LibraryWorld, name: string, rowCount: number, euros: string) {
    const rows = await lateFeeRowsOf(this, name);
    assert.equal(rows.filter((row) => row.amountCents === eurosToCents(euros)).length, rowCount);
  },
);

Then(
  "the last late fee row of {string} is {string} euros",
  async function (this: LibraryWorld, name: string, euros: string) {
    assert.equal((await lateFeeRowsOf(this, name)).at(-1)?.amountCents, eurosToCents(euros));
  },
);

Then("the loan of {string} has status {word}", async function (this: LibraryWorld, name: string, status: string) {
  const borrowing = await this.connection
    .model<BorrowingRecord>(BORROWING_MODEL)
    .findOne({ memberId: memberIdOf(this, name), referenceId: this.referenceId })
    .lean()
    .exec();
  assert.equal(borrowing?.status, status);
});
