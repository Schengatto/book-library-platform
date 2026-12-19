import { createReadStream } from "node:fs";
import { parse } from "csv-parse";
import type { CsvRow } from "./csv-row";

function ignoreUnnamedColumns(header: string[]): (string | false)[] {
  return header.map((name) => (name === "" ? false : name));
}

export function readCsvRows(path: string): AsyncIterable<CsvRow> {
  const parser = parse({ columns: ignoreUnnamedColumns, bom: true });
  return createReadStream(path).pipe(parser) as AsyncIterable<CsvRow>;
}
