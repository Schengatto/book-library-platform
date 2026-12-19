import { Types, type Connection } from "mongoose";
import { effectiveStatus } from "#src/modules/circulation/domain/effective-status";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import { createReleaseRepository } from "#src/modules/circulation/infrastructure/release-repository";
import { HOLD_FEE_CENTS } from "#src/modules/wallet/domain/fees";
import { holdRefundKey } from "#src/modules/wallet/domain/idempotency-keys";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isObjectIdString } from "#src/shared/db/object-id";
import { AppError } from "#src/shared/errors/app-error";
import { releaseCopy } from "./release-copy";

export interface CancelHoldDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export type CancelHold = (memberId: string, borrowingId: string) => Promise<BorrowingView>;

const noActiveHold = (): AppError => new AppError("NOT_FOUND", 404, "No active hold");

function explainMissedRelease(borrowing: StoredBorrowing, now: Date): AppError {
  if (effectiveStatus(borrowing, now) === "EXPIRED") {
    return new AppError("HOLD_EXPIRED", 409, "This hold has expired");
  }
  return noActiveHold();
}

export function createCancelHold({ connection, businessClock }: CancelHoldDependencies): CancelHold {
  const releases = createReleaseRepository(connection);
  const ledger = createLedgerRepository(connection);

  return async (memberId, borrowingId) => {
    if (!isObjectIdString(borrowingId)) {
      throw noActiveHold();
    }
    const now = businessClock.now();
    const memberObjectId = new Types.ObjectId(memberId);

    const cancelled = await connection.transaction(async (session) => {
      const borrowing = await releases.findMemberBorrowing(session, new Types.ObjectId(borrowingId), memberObjectId);
      if (!borrowing) {
        throw noActiveHold();
      }
      const member = await releaseCopy(connection, session, borrowing, "CANCELLED", now);
      if (!member) {
        throw explainMissedRelease(borrowing, now);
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
