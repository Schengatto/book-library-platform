import { Readable } from "node:stream";
import { Types } from "mongoose";
import type { CsvRow } from "#src/modules/catalogue/import/csv-row";
import type { ImportContext } from "#src/modules/catalogue/import/import-summary";
import type { CsvEntry } from "#src/modules/catalogue/import/read-csv";

export const IMPORTED_AT = new Date("2026-01-01T00:00:00Z");
export const FINISHED_AT = new Date("2026-01-01T00:05:00Z");

export function isbn13(index: number): string {
  const body = `978${String(index).padStart(9, "0")}`;
  const weightedSum = body.split("").reduce((sum, digit, position) => sum + Number(digit) * (position % 2 === 0 ? 1 : 3), 0);
  return body + String((10 - (weightedSum % 10)) % 10);
}

export function csvRow(overrides: Partial<CsvRow> = {}): CsvRow {
  return { row_id: "0", id: isbn13(1), title: "A title", author: "An author", publication_year: "2000", publisher: "Press", ...overrides };
}

export function entriesOf(rows: CsvRow[], firstLine = 2): AsyncIterable<CsvEntry> {
  const entries = rows.map((row, index): CsvEntry => ({ kind: "row", row, line: firstLine + index }));
  return Readable.from(entries);
}

export function createImportContext(): ImportContext {
  return { runId: new Types.ObjectId(), source: "seed", startedAt: IMPORTED_AT, clock: { now: () => FINISHED_AT } };
}
