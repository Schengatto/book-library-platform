import type { Types } from "mongoose";
import { z } from "zod";
import { BORROWING_SOURCES, BORROWING_STATUSES } from "#src/modules/circulation/domain/borrowing-status";
import { effectiveStatus } from "#src/modules/circulation/domain/effective-status";
import type { StoredBorrowing } from "./borrowing-model";

export const borrowingViewShape = {
  id: z.string(),
  referenceId: z.string(),
  isbn: z.string(),
  title: z.string(),
  author: z.string(),
  status: z.enum(BORROWING_STATUSES),
  source: z.enum(BORROWING_SOURCES),
  heldAt: z.iso.datetime(),
  holdExpiresAt: z.iso.datetime(),
  pickedUpAt: z.iso.datetime().nullable(),
  dueDate: z.iso.date().nullable(),
  closedAt: z.iso.datetime().nullable(),
  lateDaysPosted: z.int(),
  lateFeesCents: z.int(),
};

export const borrowingViewSchema = z.strictObject(borrowingViewShape).meta({ id: "Borrowing" });

export type BorrowingView = z.infer<typeof borrowingViewSchema>;

const toIso = (instant: Date | null): string | null => (instant === null ? null : instant.toISOString());

const idToString = (id: Types.ObjectId): string => id.toHexString();

export function toBorrowingView(borrowing: StoredBorrowing, now: Date): BorrowingView {
  return {
    id: idToString(borrowing._id),
    referenceId: idToString(borrowing.referenceId),
    isbn: borrowing.isbn,
    title: borrowing.title,
    author: borrowing.author,
    status: effectiveStatus(borrowing, now),
    source: borrowing.source,
    heldAt: borrowing.heldAt.toISOString(),
    holdExpiresAt: borrowing.holdExpiresAt.toISOString(),
    pickedUpAt: toIso(borrowing.pickedUpAt),
    dueDate: borrowing.dueDate,
    closedAt: toIso(borrowing.closedAt),
    lateDaysPosted: borrowing.lateDaysPosted,
    lateFeesCents: borrowing.lateFeesCents,
  };
}
