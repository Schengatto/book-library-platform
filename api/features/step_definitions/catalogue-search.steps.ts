import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { createPrefixCatalogueSearch } from "#src/modules/catalogue/search/prefix-catalogue-search";
import type { SearchFilters } from "#src/modules/catalogue/search/search-types";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import type { LibraryWorld } from "../support/world";

async function addReference(world: LibraryWorld, title: string, author: string, year: number | null): Promise<void> {
  const isbn = String(await world.connection.model(REFERENCE_MODEL).countDocuments()).padStart(10, "0");
  await world.connection.model(REFERENCE_MODEL).create({ isbn, title, author, year, ...deriveSearchFields({ isbn, title, author }) });
}

async function searchCatalogue(world: LibraryWorld, filters: SearchFilters): Promise<void> {
  const page = await createPrefixCatalogueSearch(world.connection).search(filters, null);
  world.foundTitles = page.items.map((item) => item.title);
}

Given("an empty catalogue", async function (this: LibraryWorld) {
  registerModels(this.connection);
  await syncAllIndexes(this.connection);
});

Given(
  "the catalogue holds {string} by {string} published in {int}",
  async function (this: LibraryWorld, title: string, author: string, year: number) {
    await addReference(this, title, author, year);
  },
);

Given(
  "the catalogue holds {string} by {string} with an unknown year",
  async function (this: LibraryWorld, title: string, author: string) {
    await addReference(this, title, author, null);
  },
);

When("I search the catalogue for the title {string}", async function (this: LibraryWorld, title: string) {
  await searchCatalogue(this, { title });
});

When("I search the catalogue published from {int}", async function (this: LibraryWorld, yearFrom: number) {
  await searchCatalogue(this, { yearFrom });
});

Then("the search finds {string}", function (this: LibraryWorld, title: string) {
  assert.ok(this.foundTitles.includes(title), `Expected ${title} in ${this.foundTitles.join(", ")}`);
});

Then("the search does not find {string}", function (this: LibraryWorld, title: string) {
  assert.ok(!this.foundTitles.includes(title), `Did not expect ${title} in ${this.foundTitles.join(", ")}`);
});
