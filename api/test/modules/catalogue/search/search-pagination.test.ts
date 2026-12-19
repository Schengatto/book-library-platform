import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { buildSearchQuery } from "#src/modules/catalogue/search/build-search-query";
import { decodeCursor } from "#src/modules/catalogue/search/cursor";
import { createPrefixCatalogueSearch } from "#src/modules/catalogue/search/prefix-catalogue-search";
import type { CatalogueSearch } from "#src/modules/catalogue/search/search-types";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";

const PAGE_SIZE = 20;
const REFERENCE_COUNT = 45;

function referenceDocument(index: number, title: string, year: number | null = null) {
  const isbn = String(index).padStart(10, "0");
  return { isbn, title, author: "Test Author", year, ...deriveSearchFields({ isbn, title, author: "Test Author" }) };
}

describe("search pagination", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let catalogueSearch: CatalogueSearch;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
    catalogueSearch = createPrefixCatalogueSearch(connection);
    const references = Array.from({ length: REFERENCE_COUNT }, (_, index) =>
      referenceDocument(index, `Common Book ${String(index).padStart(2, "0")}`, 1990 + (index % 10)),
    );
    await connection.model(REFERENCE_MODEL).insertMany(references);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it("walks the pages without repeating or skipping a reference when one is inserted before the cursor", async () => {
    const firstPage = await catalogueSearch.search({ title: "common" }, null);
    expect(firstPage.items).toHaveLength(PAGE_SIZE);
    expect(firstPage.nextCursor).not.toBeNull();

    await connection.model(REFERENCE_MODEL).create(referenceDocument(100, "Common Aaa First"));

    const secondPage = await catalogueSearch.search({ title: "common" }, decodeCursor(firstPage.nextCursor ?? ""));
    expect(secondPage.items).toHaveLength(PAGE_SIZE);
    const thirdPage = await catalogueSearch.search({ title: "common" }, decodeCursor(secondPage.nextCursor ?? ""));
    expect(thirdPage.items).toHaveLength(REFERENCE_COUNT - 2 * PAGE_SIZE);
    expect(thirdPage.nextCursor).toBeNull();

    const seenIds = [...firstPage.items, ...secondPage.items, ...thirdPage.items].map((item) => item.id);
    expect(new Set(seenIds).size).toBe(REFERENCE_COUNT);
    expect(secondPage.items.map((item) => item.title)).not.toContain("Common Aaa First");
  });

  it("walks a year only search by year then title", async () => {
    const firstPage = await catalogueSearch.search({ yearFrom: 1990, yearTo: 1994 }, null);
    expect(firstPage.items.every((item) => (item.year ?? 0) >= 1990 && (item.year ?? 0) <= 1994)).toBe(true);
    const years = firstPage.items.map((item) => item.year ?? 0);
    expect(years).toEqual([...years].sort((left, right) => left - right));
    expect(firstPage.nextCursor).not.toBeNull();
    const secondPage = await catalogueSearch.search({ yearFrom: 1990, yearTo: 1994 }, decodeCursor(firstPage.nextCursor ?? ""));
    expect(secondPage.items).toHaveLength(5);
    expect(secondPage.nextCursor).toBeNull();
    expect(secondPage.items.every((item) => !firstPage.items.some((seen) => seen.id === item.id))).toBe(true);
  });

  it("reports copies and free copies of each item", async () => {
    const page = await catalogueSearch.search({ title: "book 07" }, null);
    expect(page.items[0]).toMatchObject({ isbn: "0000000007", copies: 4, freeCopies: 4 });
  });

  it("uses the title prefix index of the plan", async () => {
    const plan = buildSearchQuery({ title: "common" }, null);
    const explained = await connection
      .model(REFERENCE_MODEL)
      .find(plan.filter)
      .hint(plan.hint)
      .sort(plan.sort)
      .limit(plan.limit)
      .explain("queryPlanner");
    expect(JSON.stringify(explained)).toContain("titlePrefixes_1_sortKey_1");
  });
});
