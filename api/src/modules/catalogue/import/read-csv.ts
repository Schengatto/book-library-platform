import { createReadStream } from "node:fs";
import { pipeline } from "node:stream";
import { parse } from "csv-parse";
import type { CsvRow } from "./csv-row";

export type CsvEntry = { kind: "row"; row: CsvRow; line: number } | { kind: "malformed"; line: number; detail: string };

interface ParsedRecord {
  record: CsvRow;
  info: { lines: number };
  raw: string;
}

interface SkippedRecord {
  skipped: { line: number; detail: string };
}

// Line break that closes a record, not counted among the line breaks inside it.
const TRAILING_LINE_BREAK_PATTERN = /\r?\n$/;

function nameColumns(header: string[]): string[] {
  return header.map((name) => (name === "" ? "row_id" : name));
}

function findStartLine(endLine: number, raw: string): number {
  const lineBreaksInside = raw.replace(TRAILING_LINE_BREAK_PATTERN, "").split("\n").length - 1;
  return endLine - lineBreaksInside;
}

function isBlankRecord(raw: string | undefined): boolean {
  return (raw ?? "").trim() === "";
}

function toEntry(item: ParsedRecord | SkippedRecord): CsvEntry {
  if ("skipped" in item) {
    return { kind: "malformed", ...item.skipped };
  }
  return { kind: "row", row: item.record, line: findStartLine(item.info.lines, item.raw) };
}

export async function* readCsvEntries(path: string): AsyncGenerator<CsvEntry> {
  const parser = parse({
    columns: nameColumns,
    bom: true,
    info: true,
    raw: true,
    skip_records_with_error: true,
    on_skip: (error, raw) => {
      if (isBlankRecord(raw)) {
        return undefined;
      }
      const endLine = typeof error?.lines === "number" ? error.lines : 0;
      const startLine = findStartLine(endLine, raw ?? "");
      const message = error?.message ?? "Unreadable record";
      parser.push({ skipped: { line: startLine, detail: `${message} (lines ${String(startLine)}-${String(endLine)})` } });
      return undefined;
    },
  });
  pipeline(createReadStream(path), parser, () => undefined);
  for await (const item of parser as AsyncIterable<ParsedRecord | SkippedRecord>) {
    yield toEntry(item);
  }
}
