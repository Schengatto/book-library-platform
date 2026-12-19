import { Readable } from "node:stream";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import type { CsvRow } from "#src/modules/catalogue/import/csv-row";
import { importReferences } from "#src/modules/catalogue/import/import-references";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";

const BATCH_COUNT = 8;
const BATCH_SIZE = 1000;

function isbn13(index: number): string {
  const body = `978${String(index).padStart(9, "0")}`;
  const weightedSum = body.split("").reduce((sum, digit, position) => sum + Number(digit) * (position % 2 === 0 ? 1 : 3), 0);
  return body + String((10 - (weightedSum % 10)) % 10);
}

const SHARED_ISBN = isbn13(999_999);

function buildRows(): CsvRow[] {
  return Array.from({ length: BATCH_COUNT * BATCH_SIZE }, (_, index) => {
    const isSharedRow = index % BATCH_SIZE === 0;
    const isbn = isSharedRow ? SHARED_ISBN : isbn13(index);
    return { id: isbn, title: `Title ${String(index)}`, author: "Author", publication_year: "2000", publisher: "Press" };
  });
}

describe("importReferences with the same isbn in concurrent batches", () => {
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

  it("stores the shared isbn once and counts every other row as inserted", async () => {
    const rows = buildRows();

    const summary = await importReferences(connection, Readable.from(rows) as AsyncIterable<CsvRow>, createLogger("silent"), new Date("2026-01-01T00:00:00Z"));

    const distinctIsbns = new Set(rows.map((row) => row.id)).size;
    expect(await connection.model(REFERENCE_MODEL).countDocuments()).toBe(distinctIsbns);
    expect(summary.inserted).toBe(distinctIsbns);
    expect(summary.existing).toBe(rows.length - distinctIsbns);
  }, 120_000);
});
