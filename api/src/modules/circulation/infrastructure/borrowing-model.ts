import { Schema, type Types } from "mongoose";
import {
  BORROWING_SOURCES,
  BORROWING_STATUSES,
  type BorrowingSource,
  type BorrowingStatus,
} from "#src/modules/circulation/domain/borrowing-status";

export const BORROWING_MODEL = "Borrowing";

export interface BorrowingRecord {
  memberId: Types.ObjectId;
  referenceId: Types.ObjectId;
  isbn: string;
  title: string;
  author: string;
  status: BorrowingStatus;
  active: boolean;
  source: BorrowingSource;
  heldAt: Date;
  holdExpiresAt: Date;
  pickedUpAt: Date | null;
  dueDate: string | null;
  closedAt: Date | null;
  retailPriceCents: number | null;
  purchaseDay: string | null;
  lateDaysPosted: number;
  lateFeesCents: number;
  dueSoonQueued: boolean;
  overdueQueued: boolean;
}

export type StoredBorrowing = BorrowingRecord & { _id: Types.ObjectId };

const borrowingDefinition = {
  memberId: { type: Schema.Types.ObjectId, required: true },
  referenceId: { type: Schema.Types.ObjectId, required: true },
  isbn: { type: String, required: true },
  title: { type: String, required: true },
  author: { type: String, required: true },
  status: { type: String, enum: BORROWING_STATUSES, required: true },
  active: { type: Boolean, required: true },
  source: { type: String, enum: BORROWING_SOURCES, required: true },
  heldAt: { type: Date, required: true },
  holdExpiresAt: { type: Date, required: true },
  pickedUpAt: { type: Date, default: null },
  dueDate: { type: String, default: null },
  closedAt: { type: Date, default: null },
  retailPriceCents: { type: Number, default: null },
  purchaseDay: { type: String, default: null },
  lateDaysPosted: { type: Number, default: 0 },
  lateFeesCents: { type: Number, default: 0 },
  dueSoonQueued: { type: Boolean, default: false },
  overdueQueued: { type: Boolean, default: false },
};

export const borrowingSchema = new Schema<BorrowingRecord>(borrowingDefinition, {
  autoIndex: false,
  timestamps: false,
  collection: "borrowings",
});

borrowingSchema.index({ memberId: 1, referenceId: 1 }, { unique: true, partialFilterExpression: { active: true } });
borrowingSchema.index({ status: 1, holdExpiresAt: 1 });
borrowingSchema.index({ status: 1, dueDate: 1 });
borrowingSchema.index({ status: 1, purchaseDay: 1 });
borrowingSchema.index({ memberId: 1, heldAt: -1, _id: -1 });
borrowingSchema.index({ referenceId: 1, status: 1 });
borrowingSchema.index({ heldAt: -1, _id: -1 });
