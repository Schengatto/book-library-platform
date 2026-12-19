import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";

export interface TestDatabase {
  connection: Connection;
  stop(): Promise<void>;
}

export async function startReplicaSetDatabase(): Promise<TestDatabase> {
  const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const connection = await connectMongo(replicaSet.getUri());
  registerModels(connection);
  await syncAllIndexes(connection);
  return {
    connection,
    async stop() {
      await connection.close();
      await replicaSet.stop();
    },
  };
}
