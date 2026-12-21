import { Types, type Connection } from "mongoose";
import { z } from "zod";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { borrowingViewSchema, toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import { createMemberBorrowingRepository } from "#src/modules/circulation/infrastructure/member-borrowing-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { decodeHistoryCursor, encodeHistoryCursor } from "./history-cursor";
import { createReadMemberWaitlist, memberWaitlistSchema } from "./waitlist-queries";

export const HISTORY_PAGE_SIZE = 20;

export interface MemberBorrowingsDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export const memberBorrowingsSchema = z
  .strictObject({
    ...memberWaitlistSchema.shape,
    holds: z.array(borrowingViewSchema),
    loans: z.array(borrowingViewSchema),
    history: z.strictObject({ items: z.array(borrowingViewSchema), nextCursor: z.string().nullable() }),
  })
  .meta({ id: "MemberBorrowings" });

export type MemberBorrowings = z.infer<typeof memberBorrowingsSchema>;

export type ListMemberBorrowings = (memberId: string, cursor?: string) => Promise<MemberBorrowings>;

export function createListMemberBorrowings({ connection, businessClock }: MemberBorrowingsDependencies): ListMemberBorrowings {
  const borrowings = createMemberBorrowingRepository(connection);
  const readMemberWaitlist = createReadMemberWaitlist(connection);

  return async (memberId, cursor) => {
    const now = businessClock.now();
    const memberObjectId = new Types.ObjectId(memberId);
    const after = cursor === undefined ? null : decodeHistoryCursor(cursor);
    const toView = (borrowing: StoredBorrowing): BorrowingView => toBorrowingView(borrowing, now);

    const [active, historyRows, memberWaitlist] = await Promise.all([
      borrowings.findActive(memberObjectId),
      borrowings.findHistoryPage(memberObjectId, after, HISTORY_PAGE_SIZE + 1),
      readMemberWaitlist(memberObjectId),
    ]);
    const pageRows = historyRows.slice(0, HISTORY_PAGE_SIZE);
    const lastRow = pageRows.at(-1);
    const hasMore = historyRows.length > HISTORY_PAGE_SIZE;

    return {
      holds: active.filter(({ status }) => status === "HELD").map(toView),
      loans: active.filter(({ status }) => status === "ON_LOAN").map(toView),
      history: {
        items: pageRows.map(toView),
        nextCursor: hasMore && lastRow ? encodeHistoryCursor({ heldAt: lastRow.heldAt, id: lastRow._id }) : null,
      },
      ...memberWaitlist,
    };
  };
}
