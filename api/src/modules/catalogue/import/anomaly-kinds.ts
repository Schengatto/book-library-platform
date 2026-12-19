export type RowRejectionKind = "INVALID_ISBN" | "EMPTY_TITLE" | "EMPTY_AUTHOR";

export type AnomalyKind =
  | RowRejectionKind
  | "DUPLICATE_IN_FILE"
  | "MALFORMED_ROW"
  | "WRITE_FAILED"
  | "INVALID_YEAR"
  | "IMPORT_ABORTED";

export type AnomalyCounts = Partial<Record<AnomalyKind, number>>;

export interface AnomalyDraft {
  kind: AnomalyKind;
  rowId: string | null;
  line: number;
  isbn: string | null;
  detail: string | null;
}
