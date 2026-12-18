import { loadConfig } from "./config/env";
import { connectMongo } from "./shared/db/connect-mongo";
import { syncAllIndexes } from "./shared/db/sync-indexes";
import { createLogger } from "./shared/logging/logger";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const connection = await connectMongo(config.mongoUrl);
  try {
    const syncedModels = await syncAllIndexes(connection);
    logger.info({ syncedModels }, "Indexes synced");
  } finally {
    await connection.close();
  }
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
