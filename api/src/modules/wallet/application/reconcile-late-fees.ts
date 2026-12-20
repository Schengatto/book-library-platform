import type { ClientSession } from "mongoose";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { lateFeeKey } from "#src/modules/wallet/domain/idempotency-keys";
import { lateFeeEntries, maxLateDays } from "#src/modules/wallet/domain/late-fees";
import { createLateFeeRepository } from "#src/modules/wallet/infrastructure/late-fee-repository";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import type { WalletTransactionRecord } from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import { lateDays } from "#src/shared/brussels-time";
import { sumCents } from "#src/shared/domain/money";
import type { LateFeeDependencies } from "./late-fee-dependencies";
import { purchaseLoan } from "./purchase-loan";

export interface LateFeeReconciliation {
  postedDays: number;
  purchased: boolean;
  lateDaysPosted: number;
  lateFeesCents: number;
}

export async function reconcileLateFees(
  dependencies: LateFeeDependencies,
  session: ClientSession,
  loan: StoredBorrowing,
  now: Date,
): Promise<LateFeeReconciliation> {
  const unchanged = {
    postedDays: 0, purchased: false,
    lateDaysPosted: loan.lateDaysPosted,
    lateFeesCents: loan.lateFeesCents,
  };
  const { dueDate, retailPriceCents } = loan;
  if (loan.status !== "ON_LOAN" || dueDate === null || retailPriceCents === null) {
    return unchanged;
  }
  const days = Math.min(lateDays(dueDate, now), maxLateDays(retailPriceCents));
  if (days <= loan.lateDaysPosted) {
    return unchanged;
  }
  const entries = lateFeeEntries({
    dueDate,
    fromDay: loan.lateDaysPosted + 1,
    toDay: days,
    retailPriceCents,
    lateFeesCents: loan.lateFeesCents,
  });
  const totalCents = sumCents(entries.map((entry) => entry.amountCents));

  const lateFees = createLateFeeRepository(dependencies.connection);
  const posted = await lateFees.recordPostedDays(session, {
    borrowingId: loan._id,
    expectedLateDaysPosted: loan.lateDaysPosted,
    lateDaysPosted: days,
    addedFeesCents: totalCents,
  });
  if (!posted) {
    return unchanged;
  }
  const balanceCents = await lateFees.debitMember(session, loan.memberId, totalCents);

  const borrowingId = loan._id.toHexString();
  const { rowsNewestFirst } = entries.reduceRight(
    (walk, { day, amountCents }) => {
      walk.rowsNewestFirst.push({
        memberId: loan.memberId,
        type: "LATE_FEE",
        amountCents: -amountCents,
        balanceAfterCents: walk.balanceAfterCents,
        idempotencyKey: lateFeeKey(borrowingId, day),
        cause: { kind: "BORROWING", id: borrowingId, day },
        createdAt: now,
      });
      return { balanceAfterCents: walk.balanceAfterCents + amountCents, rowsNewestFirst: walk.rowsNewestFirst };
    },
    { balanceAfterCents: balanceCents, rowsNewestFirst: [] as WalletTransactionRecord[] },
  );
  const rows = rowsNewestFirst.reverse();
  await createLedgerRepository(dependencies.connection).insertTransactions(session, rows);

  const lateFeesCents = loan.lateFeesCents + totalCents;
  const purchased = lateFeesCents === retailPriceCents;
  if (purchased) {
    await purchaseLoan(dependencies, session, loan, now);
  }
  return { postedDays: entries.length, purchased, lateDaysPosted: days, lateFeesCents };
}
