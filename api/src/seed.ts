import { loadSeedConfig } from "#src/config/seed-env";
import { upsertLibrarian } from "#src/modules/auth/upsert-librarian";
import { importReferences } from "#src/modules/catalogue/import/import-references";
import { readCsvRows } from "#src/modules/catalogue/import/read-csv";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";

async function main(): Promise<void> {
  const config = loadSeedConfig();
  const logger = createLogger(config.logLevel);
  const seededAt = systemRealClock.now();
  const connection = await connectMongo(config.mongoUrl);
  registerModels(connection);
  try {
    const syncedModels = await syncAllIndexes(connection);
    logger.info({ syncedModels }, "Indexes synced");
    await importReferences(connection, readCsvRows(config.seedCsvPath), logger, seededAt);
    await upsertLibrarian(connection, { email: config.librarianEmail, password: config.librarianPassword }, seededAt);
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
