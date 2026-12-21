export const ROW_REJECTION_KINDS = ["INVALID_ISBN", "EMPTY_TITLE", "EMPTY_AUTHOR"] as const;

export const ANOMALY_KINDS = [
  ...ROW_REJECTION_KINDS,
  "DUPLICATE_IN_FILE",
  "MALFORMED_ROW",
  "WRITE_FAILED",
  "INVALID_YEAR",
  "IMPORT_ABORTED",
] as const;

export type RowRejectionKind = (typeof ROW_REJECTION_KINDS)[number];

export type AnomalyKind = (typeof ANOMALY_KINDS)[number];

export type AnomalyCounts = Partial<Record<AnomalyKind, number>>;

export interface AnomalyDraft {
  kind: AnomalyKind;
  rowId: string | null;
  line: number;
  isbn: string | null;
  detail: string | null;
}
