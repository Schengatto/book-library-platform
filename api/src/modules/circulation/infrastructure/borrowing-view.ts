import type { Types } from "mongoose";
import type { BorrowingSource, BorrowingStatus } from "#src/modules/circulation/domain/borrowing-status";
import { effectiveStatus } from "#src/modules/circulation/domain/effective-status";
import type { StoredBorrowing } from "./borrowing-model";

export interface BorrowingView {
  id: string;
  referenceId: string;
  isbn: string;
  title: string;
  author: string;
  status: BorrowingStatus;
  source: BorrowingSource;
  heldAt: string;
  holdExpiresAt: string;
  pickedUpAt: string | null;
  dueDate: string | null;
  closedAt: string | null;
  lateDaysPosted: number;
  lateFeesCents: number;
}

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
