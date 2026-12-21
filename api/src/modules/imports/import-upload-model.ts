import { Schema, type Types } from "mongoose";

export const IMPORT_UPLOAD_MODEL = "ImportUpload";

export const IMPORT_UPLOAD_TTL_SECONDS = 24 * 60 * 60;

export interface ImportUploadRecord {
  _id: Types.ObjectId;
  csv: Buffer;
  createdAt: Date;
}

const importUploadDefinition = {
  csv: { type: Buffer, required: true },
  createdAt: { type: Date, required: true },
};

export const importUploadSchema = new Schema<ImportUploadRecord>(importUploadDefinition, {
  autoIndex: false,
  collection: "importUploads",
  timestamps: false,
});

importUploadSchema.index({ createdAt: 1 }, { expireAfterSeconds: IMPORT_UPLOAD_TTL_SECONDS });
