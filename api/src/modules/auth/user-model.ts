import { Schema } from "mongoose";

export const USER_MODEL = "User";

export const ROLES = ["MEMBER", "LIBRARIAN"] as const;

export type Role = (typeof ROLES)[number];

export interface UserRecord {
  role: Role;
  email: string | null;
  passwordHash: string | null;
  balanceCents: number;
  commitments: number;
  waitlistJoins?: number;
  deletedAt: Date | null;
  createdAt: Date;
}

const userDefinition = {
  role: { type: String, enum: ROLES, required: true },
  email: { type: String, default: null },
  passwordHash: { type: String, default: null },
  balanceCents: { type: Number, default: 0 },
  commitments: { type: Number, default: 0 },
  waitlistJoins: { type: Number, default: 0 },
  deletedAt: { type: Date, default: null },
};

export const userSchema = new Schema<UserRecord>(userDefinition, {
  autoIndex: false,
  timestamps: { createdAt: true, updatedAt: false },
});

userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
