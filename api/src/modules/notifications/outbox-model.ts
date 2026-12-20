import { Schema, type Types } from "mongoose";

export const OUTBOX_MODEL = "EmailOutbox";

export type OutboxStatus = "PENDING" | "QUEUED" | "SENT" | "FAILED" | "DROPPED";

export const OPEN_OUTBOX_STATUSES: OutboxStatus[] = ["PENDING", "QUEUED"];

export function isOpenOutboxStatus(status: OutboxStatus): boolean {
  return OPEN_OUTBOX_STATUSES.includes(status);
}

export interface OutboxRecord {
  eventKey: string;
  event: string;
  userId: Types.ObjectId;
  to: string;
  template: string;
  data: Record<string, unknown>;
  status: OutboxStatus;
  enqueuedAt: Date | null;
  claimedUntil: Date | null;
  lastError: string | null;
  createdAt: Date;
  sentAt: Date | null;
}

const outboxDefinition = {
  eventKey: { type: String, required: true },
  event: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  to: { type: String, required: true },
  template: { type: String, required: true },
  data: { type: Schema.Types.Mixed, required: true },
  status: { type: String, enum: ["PENDING", "QUEUED", "SENT", "FAILED", "DROPPED"], required: true },
  enqueuedAt: { type: Date, default: null },
  claimedUntil: { type: Date, default: null },
  lastError: { type: String, default: null },
  createdAt: { type: Date, required: true },
  sentAt: { type: Date, default: null },
};

export const outboxSchema = new Schema<OutboxRecord>(outboxDefinition, {
  autoIndex: false,
  timestamps: false,
  collection: "emailOutbox",
});

outboxSchema.index({ eventKey: 1 }, { unique: true });
outboxSchema.index({ status: 1, enqueuedAt: 1 });
outboxSchema.index({ status: 1, _id: 1 });
