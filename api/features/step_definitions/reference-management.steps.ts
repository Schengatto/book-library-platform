import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createCatalogueRepository } from "#src/modules/catalogue/repository";
import { createCatalogueService } from "#src/modules/catalogue/service";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import { createReferenceWaitlist } from "#src/modules/circulation/application/reference-waitlist-adapter";
import { AppError } from "#src/shared/errors/app-error";
import { createLogger } from "#src/shared/logging/logger";
import type { LibraryWorld } from "../support/world";

const REFERENCE = { isbn: "0439139600", title: "Harry Potter", author: "J.K. Rowling" };

function catalogueServiceOf(world: LibraryWorld) {
  const search = {
    search: () => Promise.reject(new Error("Search is not used here")),
    latestPublications: () => Promise.reject(new Error("Latest publications are not used here")),
  };
  const viewerStatusLookup = { findViewerStatus: () => Promise.resolve({ myBorrowing: null, myWaitlist: null }) };
  return createCatalogueService({
    repository: createCatalogueRepository(world.connection),
    catalogueSearch: search,
    viewerStatusLookup,
    referenceWaitlist: createReferenceWaitlist({
      connection: world.connection,
      logger: createLogger("silent"),
      businessClock: world.clock,
    }),
    businessClock: world.clock,
  });
}

async function attempt(world: LibraryWorld, action: () => Promise<unknown>): Promise<void> {
  world.lastError = null;
  try {
    await action();
  } catch (error) {
    world.lastError = error;
  }
}

async function findStoredReference(world: LibraryWorld) {
  return world.connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(world.referenceId).lean().exec();
}

Given(
  "a reference with {int} copies of which {int} are committed",
  async function (this: LibraryWorld, copies: number, committed: number) {
    const created = await this.connection
      .model(REFERENCE_MODEL)
      .create({ ...REFERENCE, copies, committed, ...deriveSearchFields(REFERENCE) });
    this.referenceId = created.id as string;
  },
);

When("the librarian sets the copies to {int}", async function (this: LibraryWorld, copies: number) {
  await attempt(this, () => catalogueServiceOf(this).editReference(this.referenceId, { copies }));
});

When("the librarian deletes the reference", async function (this: LibraryWorld) {
  await attempt(this, () => catalogueServiceOf(this).deleteReference(this.referenceId));
});

Then("the change is accepted", function (this: LibraryWorld) {
  assert.equal(this.lastError, null);
});

Then(
  "the change is refused with {string} and committed {int}",
  function (this: LibraryWorld, code: string, committed: number) {
    assert.ok(this.lastError instanceof AppError, "Expected an AppError");
    assert.equal(this.lastError.code, code);
    assert.equal(this.lastError.details.committed, committed);
  },
);

Then("the reference has {int} copies", async function (this: LibraryWorld, copies: number) {
  assert.equal((await findStoredReference(this))?.copies, copies);
});

Then("the reference is still in the catalogue", async function (this: LibraryWorld) {
  assert.notEqual(await findStoredReference(this), null);
});

Then("the reference is no longer in the catalogue", async function (this: LibraryWorld) {
  assert.equal(await findStoredReference(this), null);
});
