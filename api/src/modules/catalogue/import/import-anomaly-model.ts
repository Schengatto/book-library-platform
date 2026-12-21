import { Schema, type Types } from "mongoose";
import type { AnomalyKind } from "./anomaly-kinds";

export const IMPORT_ANOMALY_MODEL = "ImportAnomaly";

export interface ImportAnomalyRecord {
  runId: Types.ObjectId;
  kind: AnomalyKind;
  rowId: string | null;
  line: number;
  isbn: string | null;
  detail: string | null;
  createdAt: Date;
}

const importAnomalyDefinition = {
  runId: { type: Schema.Types.ObjectId, required: true },
  kind: { type: String, required: true },
  rowId: { type: String, default: null },
  line: { type: Number, required: true },
  isbn: { type: String, default: null },
  detail: { type: String, default: null },
};

export const importAnomalySchema = new Schema<ImportAnomalyRecord>(importAnomalyDefinition, {
  autoIndex: false,
  collection: "importAnomalies",
  timestamps: { createdAt: true, updatedAt: false },
});

importAnomalySchema.index({ runId: 1, kind: 1, _id: 1 });
