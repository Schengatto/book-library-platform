import { Types, type Connection } from "mongoose";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import { createReleaseRepository } from "#src/modules/circulation/infrastructure/release-repository";
import { reconcileLateFees } from "#src/modules/wallet/application/reconcile-late-fees";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isObjectIdString } from "#src/shared/db/object-id";
import type { Logger } from "#src/shared/logging/logger";
import { releaseCopy } from "./release-copy";
import { explainMissedTransition, loanPurchasedError, transitionNotFound } from "./transition-error";

export interface RecordReturnDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  logger: Logger;
}

export type RecordReturn = (borrowingId: string) => Promise<BorrowingView>;

type ReturnOutcome = { purchased: true } | { purchased: false; returned: StoredBorrowing };

export function createRecordReturn({ connection, businessClock, logger }: RecordReturnDependencies): RecordReturn {
  const releases = createReleaseRepository(connection);

  return async (borrowingId) => {
    if (!isObjectIdString(borrowingId)) {
      throw transitionNotFound("RETURN");
    }
    const now = businessClock.now();

    const outcome = await connection.transaction(async (session): Promise<ReturnOutcome> => {
      const borrowing = await releases.findBorrowing(session, new Types.ObjectId(borrowingId));
      if (!borrowing) {
        throw transitionNotFound("RETURN");
      }
      const reconciliation = await reconcileLateFees({ connection, logger }, session, borrowing, now);
      if (reconciliation.purchased) {
        return { purchased: true };
      }
      const member = await releaseCopy({ connection, logger }, session, borrowing, "RETURNED", now);
      if (!member) {
        throw explainMissedTransition("RETURN", borrowing, now);
      }
      const { lateDaysPosted, lateFeesCents } = reconciliation;
      return {
        purchased: false,
        returned: { ...borrowing, status: "RETURNED", active: false, closedAt: now, lateDaysPosted, lateFeesCents },
      };
    });
    if (outcome.purchased) {
      throw loanPurchasedError();
    }
    return toBorrowingView(outcome.returned, now);
  };
}
