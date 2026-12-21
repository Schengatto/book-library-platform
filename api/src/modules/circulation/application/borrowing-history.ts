import type { Connection, Types } from "mongoose";
import { z } from "zod";
import type { BorrowingStatus } from "#src/modules/circulation/domain/borrowing-status";
import { createDeskRepository } from "#src/modules/circulation/infrastructure/desk-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { deskRowSchema, toDeskRows } from "./desk-row";
import { decodeHistoryCursor, encodeHistoryCursor } from "./history-cursor";
import { HISTORY_PAGE_SIZE } from "./member-borrowings";

export interface BorrowingHistoryDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export interface BorrowingHistoryFilters {
  email?: string | undefined;
  isbn?: string | undefined;
  status?: BorrowingStatus | undefined;
  cursor?: string | undefined;
}

export const borrowingHistoryPageSchema = z
  .strictObject({ items: z.array(deskRowSchema), nextCursor: z.string().nullable() })
  .meta({ id: "BorrowingHistoryPage" });

export type BorrowingHistoryPage = z.infer<typeof borrowingHistoryPageSchema>;

export type BorrowingHistory = (filters: BorrowingHistoryFilters) => Promise<BorrowingHistoryPage>;

const EMPTY_PAGE: BorrowingHistoryPage = { items: [], nextCursor: null };

export function createBorrowingHistory({ connection, businessClock }: BorrowingHistoryDependencies): BorrowingHistory {
  const desk = createDeskRepository(connection);

  const resolveMemberId = async (email: string | undefined): Promise<Types.ObjectId | null | undefined> =>
    email === undefined ? undefined : desk.findUserIdByEmail(email);

  const resolveReferenceId = async (isbn: string | undefined): Promise<Types.ObjectId | null | undefined> =>
    isbn === undefined ? undefined : desk.findReferenceIdByIsbn(isbn);

  return async ({ email, isbn, status, cursor }) => {
    const now = businessClock.now();
    const after = cursor === undefined ? null : decodeHistoryCursor(cursor);
    const [memberId, referenceId] = await Promise.all([resolveMemberId(email), resolveReferenceId(isbn)]);
    if (memberId === null || referenceId === null) {
      return EMPTY_PAGE;
    }

    const fetched = await desk.findHistoryPage({ memberId, referenceId, status }, now, after, HISTORY_PAGE_SIZE + 1);
    const pageRows = fetched.slice(0, HISTORY_PAGE_SIZE);
    const lastRow = pageRows.at(-1);
    const hasMore = fetched.length > HISTORY_PAGE_SIZE;

    return {
      items: await toDeskRows(desk, pageRows, now),
      nextCursor: hasMore && lastRow ? encodeHistoryCursor({ heldAt: lastRow.heldAt, id: lastRow._id }) : null,
    };
  };
}
