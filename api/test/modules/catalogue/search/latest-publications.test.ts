import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import { createPrefixCatalogueSearch } from "#src/modules/catalogue/search/prefix-catalogue-search";
import type { CatalogueSearch } from "#src/modules/catalogue/search/search-types";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";

const PAGE_SIZE = 20;

function referenceDocument(index: number, title: string, year: number | null) {
  const isbn = String(index).padStart(10, "0");
  return {
    isbn,
    title,
    author: "Test Author",
    year,
    copies: 4,
    committed: 1,
    ...deriveSearchFields({ isbn, title, author: "Test Author" }),
  };
}

describe("latest publications", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let catalogueSearch: CatalogueSearch;

  const replaceCatalogue = async (references: ReturnType<typeof referenceDocument>[]) => {
    await connection.model(REFERENCE_MODEL).deleteMany({});
    await connection.model(REFERENCE_MODEL).insertMany(references);
  };

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
    catalogueSearch = createPrefixCatalogueSearch(connection);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it("orders by year descending and by title within a year", async () => {
    await replaceCatalogue([
      referenceDocument(1, "Old Book", 1999),
      referenceDocument(2, "Zebra Book", 2024),
      referenceDocument(3, "Alpha Book", 2024),
      referenceDocument(4, "Middle Book", 2010),
    ]);

    const items = await catalogueSearch.latestPublications();

    expect(items.map(({ title }) => title)).toEqual(["Alpha Book", "Zebra Book", "Middle Book", "Old Book"]);
  });

  it("leaves out the references with an unknown year", async () => {
    await replaceCatalogue([referenceDocument(1, "Known Book", 1990), referenceDocument(2, "Unknown Book", null)]);

    const items = await catalogueSearch.latestPublications();

    expect(items.map(({ title }) => title)).toEqual(["Known Book"]);
  });

  it("returns at most one page of the newest references", async () => {
    await replaceCatalogue(
      Array.from({ length: PAGE_SIZE + 5 }, (_, index) =>
        referenceDocument(index, `Book ${String(index).padStart(2, "0")}`, 1900 + index),
      ),
    );

    const items = await catalogueSearch.latestPublications();

    expect(items).toHaveLength(PAGE_SIZE);
    expect(items[0]?.year).toBe(1900 + PAGE_SIZE + 4);
    expect(items[PAGE_SIZE - 1]?.year).toBe(1905);
  });

  it("answers the search item shape with the free copies", async () => {
    await replaceCatalogue([referenceDocument(1, "Shaped Book", 2001)]);

    const [item] = await catalogueSearch.latestPublications();

    expect(item).toEqual({
      id: expect.any(String),
      isbn: "0000000001",
      title: "Shaped Book",
      author: "Test Author",
      year: 2001,
      copies: 4,
      freeCopies: 3,
    });
  });

  it("answers an empty list on an empty catalogue", async () => {
    await replaceCatalogue([]);

    expect(await catalogueSearch.latestPublications()).toEqual([]);
  });
});
