const ANOMALY_LABELS: Record<string, string> = {
  INVALID_ISBN: "Invalid ISBN",
  EMPTY_TITLE: "Missing title",
  EMPTY_AUTHOR: "Missing author",
  DUPLICATE_IN_FILE: "Duplicate in file",
  MALFORMED_ROW: "Malformed row",
  WRITE_FAILED: "Write failed",
  INVALID_YEAR: "Invalid year",
  IMPORT_ABORTED: "Import aborted",
};

export function anomalyLabel(kind: string): string {
  return ANOMALY_LABELS[kind] ?? kind;
}
