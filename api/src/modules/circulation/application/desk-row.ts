import { lateDays } from "#src/shared/brussels-time";
import { maxLateDays } from "#src/modules/wallet/domain/late-fees";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import type { DeskRepository } from "#src/modules/circulation/infrastructure/desk-repository";

export type DeskRow = BorrowingView & { memberEmail: string | null; lateDays: number };

function openLoanLateDays(row: StoredBorrowing, now: Date): number {
  if (row.status !== "ON_LOAN" || row.dueDate === null) {
    return 0;
  }
  const daysLate = lateDays(row.dueDate, now);
  return row.retailPriceCents === null ? daysLate : Math.min(daysLate, maxLateDays(row.retailPriceCents));
}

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
    lateDays: openLoanLateDays(row, now),
  }));
}
