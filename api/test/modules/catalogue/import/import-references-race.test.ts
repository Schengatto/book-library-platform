import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import type { CsvRow } from "#src/modules/catalogue/import/csv-row";
import { REFERENCES_PER_BULK_WRITE, importReferences } from "#src/modules/catalogue/import/import-references";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { createImportContext, csvRow, entriesOf, isbn13 } from "../../../support/import-fixtures";

const BATCH_COUNT = 4;

function buildRows(): CsvRow[] {
  return Array.from({ length: BATCH_COUNT * REFERENCES_PER_BULK_WRITE }, (_, index) => csvRow({ id: isbn13(index), title: `Title ${String(index)}` }));
}

describe("importReferences with the same isbn in concurrent runs", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it("stores each isbn once and records no write failure while two runs race on every row", async () => {
    const rows = buildRows();
    const logger = createLogger("silent");

    const summaries = await Promise.all([
      importReferences(connection, entriesOf(rows), logger, createImportContext()),
      importReferences(connection, entriesOf(rows), logger, createImportContext()),
    ]);

    expect(await connection.model(REFERENCE_MODEL).countDocuments()).toBe(rows.length);
    expect(summaries[0].inserted + summaries[1].inserted).toBe(rows.length);
    expect(summaries[0].existing + summaries[1].existing).toBe(rows.length);
    expect(summaries.map((summary) => summary.anomaliesByKind)).toEqual([{}, {}]);
  }, 120_000);
});
