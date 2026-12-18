import type { Connection } from "mongoose";

export async function syncAllIndexes(connection: Connection): Promise<number> {
  const syncedModels = await connection.syncIndexes();
  return Object.keys(syncedModels).length;
}
