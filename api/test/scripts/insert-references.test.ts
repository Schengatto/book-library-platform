import { MongoMemoryServer } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { insertSyntheticReferences, syntheticIsbn } from "../../scripts/load/insert-references";
import { createRandomSource, createVocabulary } from "../../scripts/load/vocabulary";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";

describe("syntheticIsbn", () => {
  it("builds 13 digits with a valid check digit", () => {
    expect(syntheticIsbn(0)).toBe("9780000000002");
    expect(syntheticIsbn(1)).toHaveLength(13);
  });
});

describe("insertSyntheticReferences", () => {
  let server: MongoMemoryServer;
  let connection: Connection;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    connection = await connectMongo(server.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
  }, 60_000);

  afterAll(async () => {
    await connection.close();
    await server.stop();
  });

  it("inserts the total in batches, with search fields and unique isbns", async () => {
    const model = connection.model<ReferenceRecord>(REFERENCE_MODEL);
    const reportedBatches: number[] = [];

    await insertSyntheticReferences(model, {
      total: 25,
      batchSize: 10,
      concurrentBatches: 2,
      vocabulary: createVocabulary(3),
      yearRandom: createRandomSource(4),
      loadedAt: new Date(0),
      onBatchInserted: (insertedSoFar) => reportedBatches.push(insertedSoFar),
    });

    const stored = await model.find().lean();
    expect(reportedBatches).toEqual([20, 25]);
    expect(stored).toHaveLength(25);
    expect(new Set(stored.map((reference) => reference.isbn)).size).toBe(25);
    expect(stored.every((reference) => reference.titlePrefixes.length > 0 && reference.sortKey.includes("\u0000"))).toBe(true);
  });
});
