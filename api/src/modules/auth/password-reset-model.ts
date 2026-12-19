import { Schema, type Types } from "mongoose";

export const PASSWORD_RESET_MODEL = "PasswordReset";

export interface PasswordResetRecord {
  tokenHash: string;
  userId: Types.ObjectId;
  expiresAt: Date;
  usedAt: Date | null;
}

const passwordResetDefinition = {
  tokenHash: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
};

export const passwordResetSchema = new Schema<PasswordResetRecord>(passwordResetDefinition, {
  autoIndex: false,
  timestamps: false,
  collection: "passwordResets",
});

passwordResetSchema.index({ tokenHash: 1 }, { unique: true });
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
passwordResetSchema.index({ userId: 1 }, { unique: true });
