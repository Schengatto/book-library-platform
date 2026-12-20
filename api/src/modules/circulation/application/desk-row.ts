import { lateDays } from "#src/shared/brussels-time";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import type { DeskRepository } from "#src/modules/circulation/infrastructure/desk-repository";

export type DeskRow = BorrowingView & { memberEmail: string | null; lateDays: number };

export async function toDeskRows(
  desk: Pick<DeskRepository, "findMemberEmails">,
  rows: StoredBorrowing[],
  now: Date,
): Promise<DeskRow[]> {
  if (rows.length === 0) {
    return [];
  }
  const distinctMemberIds = [...new Map(rows.map(({ memberId }) => [memberId.toHexString(), memberId])).values()];
  const emails = await desk.findMemberEmails(distinctMemberIds);
  return rows.map((row) => ({
    ...toBorrowingView(row, now),
    memberEmail: emails.get(row.memberId.toHexString()) ?? null,
    lateDays: row.dueDate === null ? 0 : lateDays(row.dueDate, now),
  }));
}
