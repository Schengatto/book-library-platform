import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { connectMongo } from "../../src/shared/db/connect-mongo";

let replicaSet: MongoMemoryReplSet | undefined;
let connection: Connection | undefined;

export async function startTestDatabase(): Promise<void> {
  replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  connection = await connectMongo(replicaSet.getUri());
}

export async function stopTestDatabase(): Promise<void> {
  await connection?.close();
  await replicaSet?.stop();
}

export function getTestConnection(): Connection {
  if (!connection) {
    throw new Error("Test database is not started");
  }
  return connection;
}
