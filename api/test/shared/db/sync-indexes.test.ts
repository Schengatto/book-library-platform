import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Schema, type Connection } from "mongoose";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";

describe("syncAllIndexes", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it("does not build indexes on connect", async () => {
    const schema = new Schema({ isbn: String });
    schema.index({ isbn: 1 }, { unique: true });
    const model = connection.model("LazyBook", schema);
    await model.createCollection();

    const indexNames = (await model.collection.indexes()).map((index) => index.name);

    expect(indexNames).toEqual(["_id_"]);
  });

  it("creates the declared indexes and returns the number of synced models", async () => {
    const schema = new Schema({ code: String });
    schema.index({ code: 1 }, { unique: true });
    const model = connection.model("SyncedBook", schema);
    await model.createCollection();

    const syncedModels = await syncAllIndexes(connection);

    const indexNames = (await model.collection.indexes()).map((index) => index.name);
    expect(indexNames).toContain("code_1");
    expect(syncedModels).toBe(2);
  });
});
