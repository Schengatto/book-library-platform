import type { ClientSession, Types } from "mongoose";
import { createLateFeeRepository } from "#src/modules/wallet/infrastructure/late-fee-repository";
import { brusselsDay } from "#src/shared/brussels-time";
import type { LateFeeDependencies } from "./late-fee-dependencies";
import { reconcileLateFees } from "./reconcile-late-fees";

export async function reconcileMemberLateFees(
  dependencies: LateFeeDependencies,
  session: ClientSession,
  memberId: Types.ObjectId,
  now: Date,
): Promise<void> {
  const overdueLoans = await createLateFeeRepository(dependencies.connection).findOverdueLoans(
    session,
    memberId,
    brusselsDay(now),
  );
  for (const loan of overdueLoans) {
    await reconcileLateFees(dependencies, session, loan, now);
  }
}
