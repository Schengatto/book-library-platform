import { Types, type Connection } from "mongoose";
import { toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import { createReleaseRepository } from "#src/modules/circulation/infrastructure/release-repository";
import { HOLD_FEE_CENTS } from "#src/modules/wallet/domain/fees";
import { holdRefundKey } from "#src/modules/wallet/domain/idempotency-keys";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isObjectIdString } from "#src/shared/db/object-id";
import type { Logger } from "#src/shared/logging/logger";
import { releaseCopy } from "./release-copy";
import { explainMissedTransition, transitionNotFound } from "./transition-error";

export interface CancelHoldDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  logger: Logger;
}

export type CancelHold = (memberId: string, borrowingId: string) => Promise<BorrowingView>;

export function createCancelHold({ connection, businessClock, logger }: CancelHoldDependencies): CancelHold {
  const releases = createReleaseRepository(connection);
  const ledger = createLedgerRepository(connection);

  return async (memberId, borrowingId) => {
    if (!isObjectIdString(borrowingId)) {
      throw transitionNotFound("CANCEL");
    }
    const now = businessClock.now();
    const memberObjectId = new Types.ObjectId(memberId);

    const cancelled = await connection.transaction(async (session) => {
      const borrowing = await releases.findMemberBorrowing(session, new Types.ObjectId(borrowingId), memberObjectId);
      if (!borrowing) {
        throw transitionNotFound("CANCEL");
      }
      const member = await releaseCopy({ connection, logger }, session, borrowing, "CANCELLED", now);
      if (!member) {
        throw explainMissedTransition("CANCEL", borrowing, now);
      }
      const balanceAfterCents = await releases.creditMember(session, memberObjectId, HOLD_FEE_CENTS);
      const canonicalId = borrowing._id.toHexString();
      await ledger.insertTransaction(session, {
        memberId: memberObjectId,
        type: "HOLD_FEE_REFUND",
        amountCents: HOLD_FEE_CENTS,
        balanceAfterCents,
        idempotencyKey: holdRefundKey(canonicalId),
        cause: { kind: "BORROWING", id: canonicalId },
        createdAt: now,
      });
      return { ...borrowing, status: "CANCELLED" as const, active: false, closedAt: now };
    });
    return toBorrowingView(cancelled, now);
  };
}
