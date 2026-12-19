import { Types } from "mongoose";
import { loadSeedConfig } from "#src/config/seed-env";
import { importReferences } from "#src/modules/catalogue/import/import-references";
import { readCsvEntries } from "#src/modules/catalogue/import/read-csv";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { createLogger } from "#src/shared/logging/logger";

async function main(): Promise<void> {
  const config = loadSeedConfig();
  const logger = createLogger(config.logLevel);
  const startedAt = systemRealClock.now();
  const connection = await connectMongo(config.mongoUrl);
  registerModels(connection);
  try {
    const context = { runId: new Types.ObjectId(), startedAt, clock: systemRealClock };
    await importReferences(connection, readCsvEntries(config.seedCsvPath), logger, context);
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
