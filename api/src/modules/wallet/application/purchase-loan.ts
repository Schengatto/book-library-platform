import type { ClientSession } from "mongoose";
import { releaseFilter } from "#src/modules/circulation/domain/release-filter";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { createReleaseRepository } from "#src/modules/circulation/infrastructure/release-repository";
import { createLateFeeRepository } from "#src/modules/wallet/infrastructure/late-fee-repository";
import type { LateFeeDependencies } from "./late-fee-dependencies";

export async function purchaseLoan(
  { connection, logger }: LateFeeDependencies,
  session: ClientSession,
  loan: StoredBorrowing,
  now: Date,
): Promise<void> {
  const releases = createReleaseRepository(connection);

  const closed = await releases.closeBorrowing(session, releaseFilter(loan._id, "PURCHASED", now), "PURCHASED", now);
  if (!closed) {
    throw new Error("Loan is not on loan anymore while purchasing it");
  }
  await createLateFeeRepository(connection).removePurchasedCopy(session, loan.referenceId);
  if (!(await releases.releaseMemberCommitment(session, loan.memberId))) {
    throw new Error("Member not found or without commitments while purchasing a loan");
  }
  logger.info({ borrowingId: loan._id.toHexString() }, "LoanPurchased");
}
