import { loadPrepareDatabaseConfig } from "#src/config/seed-env";
import { upsertLibrarian } from "#src/modules/auth/upsert-librarian";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";

async function main(): Promise<void> {
  const config = loadPrepareDatabaseConfig();
  const logger = createLogger(config.logLevel);
  const preparedAt = systemRealClock.now();
  const connection = await connectMongo(config.mongoUrl);
  registerModels(connection);
  try {
    const syncedModels = await syncAllIndexes(connection);
    logger.info({ syncedModels }, "Indexes synced");
    await upsertLibrarian(connection, { email: config.librarianEmail, password: config.librarianPassword }, preparedAt);
    logger.info("Librarian ensured");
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
