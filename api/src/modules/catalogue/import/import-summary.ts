import type { Types } from "mongoose";
import type { AnomalyCounts } from "./anomaly-kinds";
import type { ImportRunSource } from "./import-run-model";

export interface ImportSummary {
  recordsRead: number;
  inserted: number;
  existing: number;
  skipped: number;
  anomaliesByKind: AnomalyCounts;
}

export interface ImportContext {
  runId: Types.ObjectId;
  source: ImportRunSource;
  startedAt: Date;
  clock: { now(): Date };
}

export function createEmptySummary(): ImportSummary {
  return { recordsRead: 0, inserted: 0, existing: 0, skipped: 0, anomaliesByKind: {} };
}
