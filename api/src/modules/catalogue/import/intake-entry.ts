import type { AnyBulkWriteOperation } from "mongoose";
import type { ReferenceRecord } from "#src/modules/catalogue/reference-model";
import type { AnomalyRecorder } from "./anomaly-recorder";
import type { AnomalyDraft } from "./anomaly-kinds";
import type { BatchWriter } from "./batch-writer";
import { mapCsvRow, type CsvRow, type NewReference } from "./csv-row";
import type { ImportSummary } from "./import-summary";
import type { CsvEntry } from "./read-csv";

export interface IntakeContext {
  summary: ImportSummary;
  anomalies: AnomalyRecorder;
  writer: BatchWriter;
  importedAt: Date;
  currentYear: number;
  acceptedIsbns: Set<string>;
}

function toUpsertOperation(reference: NewReference, importedAt: Date): AnyBulkWriteOperation<ReferenceRecord> {
  return {
    updateOne: {
      filter: { isbn: reference.isbn },
      update: { $setOnInsert: { ...reference, createdAt: importedAt, updatedAt: importedAt } },
      upsert: true,
    },
  };
}

function toRowId(row: CsvRow): string | null {
  const rowId = row.row_id ?? "";
  return rowId === "" ? null : rowId;
}

function reject(context: IntakeContext, draft: AnomalyDraft): void {
  context.summary.skipped += 1;
  context.anomalies.record(draft);
}

export async function intakeEntry(entry: CsvEntry, context: IntakeContext): Promise<void> {
  context.summary.recordsRead += 1;
  if (entry.kind === "malformed") {
    reject(context, { kind: "MALFORMED_ROW", rowId: null, line: entry.line, isbn: null, detail: entry.detail });
    return;
  }
  const { row, line } = entry;
  const rowId = toRowId(row);
  const mapped = mapCsvRow(row, context.currentYear);
  if (mapped.kind === "skipped") {
    reject(context, { kind: mapped.reason, rowId, line, isbn: mapped.rawIsbn, detail: null });
    return;
  }
  const { reference, invalidYearRaw } = mapped;
  if (context.acceptedIsbns.has(reference.isbn)) {
    reject(context, { kind: "DUPLICATE_IN_FILE", rowId, line, isbn: row.id, detail: reference.isbn });
    return;
  }
  context.acceptedIsbns.add(reference.isbn);
  if (invalidYearRaw !== null) {
    context.anomalies.record({ kind: "INVALID_YEAR", rowId, line, isbn: row.id, detail: invalidYearRaw });
  }
  await context.writer.add({
    operation: toUpsertOperation(reference, context.importedAt),
    origin: { rowId, line, isbn: row.id },
  });
}
