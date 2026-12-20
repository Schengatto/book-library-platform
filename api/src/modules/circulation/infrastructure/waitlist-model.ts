import { Schema, type Types } from "mongoose";
import { WAITLIST_STATUSES, type WaitlistStatus } from "#src/modules/circulation/domain/waitlist-entry";

export const WAITLIST_MODEL = "WaitlistEntry";

export interface WaitlistEntryRecord {
  referenceId: Types.ObjectId;
  memberId: Types.ObjectId;
  isbn: string;
  title: string;
  author: string;
  status: WaitlistStatus;
  joinedAt: Date;
  closedAt: Date | null;
}

export type StoredWaitlistEntry = WaitlistEntryRecord & { _id: Types.ObjectId };

const waitlistDefinition = {
  referenceId: { type: Schema.Types.ObjectId, required: true },
  memberId: { type: Schema.Types.ObjectId, required: true },
  isbn: { type: String, required: true },
  title: { type: String, required: true },
  author: { type: String, required: true },
  status: { type: String, enum: WAITLIST_STATUSES, required: true },
  joinedAt: { type: Date, required: true },
  closedAt: { type: Date, default: null },
};

export const waitlistSchema = new Schema<WaitlistEntryRecord>(waitlistDefinition, {
  autoIndex: false,
  timestamps: false,
  collection: "waitlist",
});

waitlistSchema.index({ referenceId: 1, memberId: 1 }, { unique: true, partialFilterExpression: { status: "WAITING" } });
waitlistSchema.index({ referenceId: 1, status: 1, joinedAt: 1, _id: 1 });
waitlistSchema.index({ memberId: 1, status: 1 });
