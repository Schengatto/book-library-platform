import { loadConfig } from "#src/config/env";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";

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
