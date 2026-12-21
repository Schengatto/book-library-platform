import { Schema, type Types } from "mongoose";
import type { AnomalyCounts } from "./anomaly-kinds";

export const IMPORT_RUN_MODEL = "ImportRun";

export type ImportRunStatus = "RUNNING" | "COMPLETED" | "ABORTED";

export type ImportRunSource = "seed" | "upload";

export interface ImportRunRecord {
  _id: Types.ObjectId;
  source: ImportRunSource;
  startedAt: Date;
  finishedAt: Date | null;
  status: ImportRunStatus;
  recordsRead: number;
  inserted: number;
  existing: number;
  skipped: number;
  anomaliesByKind: AnomalyCounts;
}

const importRunDefinition = {
  source: { type: String, required: true },
  startedAt: { type: Date, required: true },
  finishedAt: { type: Date, default: null },
  status: { type: String, required: true },
  recordsRead: { type: Number, default: 0 },
  inserted: { type: Number, default: 0 },
  existing: { type: Number, default: 0 },
  skipped: { type: Number, default: 0 },
  anomaliesByKind: { type: Schema.Types.Mixed, default: {} },
};

export const importRunSchema = new Schema<ImportRunRecord>(importRunDefinition, {
  autoIndex: false,
  collection: "importRuns",
  minimize: false,
  timestamps: false,
});

importRunSchema.index({ startedAt: -1 });
