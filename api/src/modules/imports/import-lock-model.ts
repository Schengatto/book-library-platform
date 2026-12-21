import { Schema, type Types } from "mongoose";

export const IMPORT_LOCK_MODEL = "ImportLock";

export const CATALOGUE_IMPORT_LOCK_ID = "catalogue";

export const IMPORT_LOCK_LEASE_MS = 30 * 60 * 1000;

export interface ImportLockRecord {
  _id: string;
  runId: Types.ObjectId;
  lockedUntil: Date;
}

const importLockDefinition = {
  _id: { type: String, required: true },
  runId: { type: Schema.Types.ObjectId, required: true },
  lockedUntil: { type: Date, required: true },
};

export const importLockSchema = new Schema<ImportLockRecord>(importLockDefinition, {
  autoIndex: false,
  collection: "importLocks",
  timestamps: false,
});
