import { Schema, type Types } from "mongoose";

export const SESSION_MODEL = "Session";

export interface SessionRecord {
  tokenHash: string;
  userId: Types.ObjectId;
  expiresAt: Date;
  lastSeenAt: Date;
  createdAt: Date;
}

const sessionDefinition = {
  tokenHash: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  expiresAt: { type: Date, required: true },
  lastSeenAt: { type: Date, required: true },
};

export const sessionSchema = new Schema<SessionRecord>(sessionDefinition, {
  autoIndex: false,
  timestamps: { createdAt: true, updatedAt: false },
});

sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ userId: 1 });
