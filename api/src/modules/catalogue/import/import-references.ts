import type { AnyBulkWriteOperation, Connection } from "mongoose";
import type { Logger } from "#src/shared/logging/logger";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { mapCsvRow, type CsvRow, type NewReference } from "./csv-row";

export interface ImportSummary {
  inserted: number;
  existing: number;
  skipped: number;
}

const BATCH_SIZE = 1000;
const CONCURRENT_BATCHES = 4;

function toUpsertOperation(reference: NewReference, importedAt: Date): AnyBulkWriteOperation<ReferenceRecord> {
  return {
    updateOne: {
      filter: { isbn: reference.isbn },
      update: { $setOnInsert: { ...reference, createdAt: importedAt, updatedAt: importedAt } },
      upsert: true,
    },
  };
}

async function writeBatch(
  connection: Connection,
  operations: AnyBulkWriteOperation<ReferenceRecord>[],
  summary: ImportSummary,
): Promise<void> {
  const result = await connection.model(REFERENCE_MODEL).bulkWrite(operations, { ordered: false, timestamps: false });
  summary.inserted += result.upsertedCount;
  summary.existing += result.matchedCount;
}

export async function importReferences(
  connection: Connection,
  rows: AsyncIterable<CsvRow>,
  logger: Logger,
  importedAt: Date,
): Promise<ImportSummary> {
  const summary: ImportSummary = { inserted: 0, existing: 0, skipped: 0 };
  let pending: AnyBulkWriteOperation<ReferenceRecord>[] = [];
  let inFlight: Promise<void>[] = [];
  for await (const row of rows) {
    const mapped = mapCsvRow(row);
    if (mapped.kind === "skipped") {
      summary.skipped += 1;
      logger.warn({ isbn: mapped.rawIsbn }, "Row skipped: invalid ISBN, empty title or empty author");
      continue;
    }
    pending.push(toUpsertOperation(mapped.reference, importedAt));
    if (pending.length === BATCH_SIZE) {
      inFlight.push(writeBatch(connection, pending, summary));
      pending = [];
    }
    if (inFlight.length === CONCURRENT_BATCHES) {
      await Promise.all(inFlight);
      inFlight = [];
    }
  }
  if (pending.length > 0) {
    inFlight.push(writeBatch(connection, pending, summary));
  }
  await Promise.all(inFlight);
  logger.info(summary, "References imported");
  return summary;
}
