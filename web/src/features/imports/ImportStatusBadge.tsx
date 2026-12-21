import { IMPORT_STATUS_LABELS, type ImportRunStatus } from "./imports-api";

const BADGE_TONES: Record<ImportRunStatus, string> = {
  RUNNING: "border-brand-200 bg-brand-50 text-brand-700",
  COMPLETED: "border-green-200 bg-green-50 text-green-800",
  ABORTED: "border-red-200 bg-red-50 text-red-700",
};

export function ImportStatusBadge({ status }: { status: ImportRunStatus }) {
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-sm font-semibold ${BADGE_TONES[status]}`}>
      {IMPORT_STATUS_LABELS[status]}
    </span>
  );
}
