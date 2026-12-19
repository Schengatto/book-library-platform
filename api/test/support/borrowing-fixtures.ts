import type { Connection } from "mongoose";
import { BORROWING_MODEL, type BorrowingRecord } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FIXTURE_NOW } from "./circulation-fixtures";

export type BorrowingRow = Pick<BorrowingRecord, "memberId" | "referenceId"> & Partial<BorrowingRecord>;

function completeRow(row: BorrowingRow, index: number): BorrowingRecord {
  return {
    isbn: `row-${String(index)}`,
    title: "Dune",
    author: "Frank Herbert",
    status: "HELD",
    active: true,
    source: "ONLINE",
    heldAt: FIXTURE_NOW,
    holdExpiresAt: new Date(FIXTURE_NOW.getTime() + 48 * 3_600_000),
    pickedUpAt: null,
    dueDate: null,
    closedAt: null,
    retailPriceCents: null,
    purchaseDay: null,
    lateDaysPosted: 0,
    lateFeesCents: 0,
    dueSoonQueued: false,
    overdueQueued: false,
    ...row,
  };
}

export async function insertBorrowingRows(connection: Connection, rows: BorrowingRow[]): Promise<void> {
  await connection.model(BORROWING_MODEL).insertMany(rows.map(completeRow));
}
