import { z } from "zod";
import { lateDays } from "#src/shared/brussels-time";
import { chargeableLateDays } from "#src/modules/wallet/domain/late-fees";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { borrowingViewShape, toBorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import type { DeskRepository } from "#src/modules/circulation/infrastructure/desk-repository";

export const deskRowSchema = z
  .strictObject({ ...borrowingViewShape, memberEmail: z.string().nullable(), lateDays: z.int() })
  .meta({ id: "DeskRow" });

export type DeskRow = z.infer<typeof deskRowSchema>;

function openLoanLateDays(row: StoredBorrowing, now: Date): number {
  if (row.status !== "ON_LOAN" || row.dueDate === null) {
    return 0;
  }
  return row.retailPriceCents === null
    ? lateDays(row.dueDate, now)
    : chargeableLateDays(row.dueDate, row.retailPriceCents, now);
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
