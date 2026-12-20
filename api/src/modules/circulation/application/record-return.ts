import { Types, type Connection } from "mongoose";
import { toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import { createReleaseRepository } from "#src/modules/circulation/infrastructure/release-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isObjectIdString } from "#src/shared/db/object-id";
import { releaseCopy } from "./release-copy";
import { explainMissedTransition, transitionNotFound } from "./transition-error";

export interface RecordReturnDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export type RecordReturn = (borrowingId: string) => Promise<BorrowingView>;

export function createRecordReturn({ connection, businessClock }: RecordReturnDependencies): RecordReturn {
  const releases = createReleaseRepository(connection);

  return async (borrowingId) => {
    if (!isObjectIdString(borrowingId)) {
      throw transitionNotFound("RETURN");
    }
    const now = businessClock.now();

    const returned = await connection.transaction(async (session) => {
      const borrowing = await releases.findBorrowing(session, new Types.ObjectId(borrowingId));
      if (!borrowing) {
        throw transitionNotFound("RETURN");
      }
      const member = await releaseCopy(connection, session, borrowing, "RETURNED", now);
      if (!member) {
        throw explainMissedTransition("RETURN", borrowing, now);
      }
      return { ...borrowing, status: "RETURNED" as const, active: false, closedAt: now };
    });
    return toBorrowingView(returned, now);
  };
}
