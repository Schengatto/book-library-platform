import { Types, type Connection } from "mongoose";
import { dueDate, purchaseDay } from "#src/modules/circulation/domain/loan-dates";
import { liveHoldFilter } from "#src/modules/circulation/domain/release-filter";
import { toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import { createPickupRepository } from "#src/modules/circulation/infrastructure/pickup-repository";
import { createReleaseRepository } from "#src/modules/circulation/infrastructure/release-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isObjectIdString } from "#src/shared/db/object-id";
import { explainMissedTransition, transitionNotFound } from "./transition-error";

export interface ConfirmPickupDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export type ConfirmPickup = (borrowingId: string) => Promise<BorrowingView>;

export function createConfirmPickup({ connection, businessClock }: ConfirmPickupDependencies): ConfirmPickup {
  const releases = createReleaseRepository(connection);
  const pickups = createPickupRepository(connection);

  return async (borrowingId) => {
    if (!isObjectIdString(borrowingId)) {
      throw transitionNotFound("PICKUP");
    }
    const now = businessClock.now();
    const borrowingObjectId = new Types.ObjectId(borrowingId);

    const pickedUp = await connection.transaction(async (session) => {
      const borrowing = await releases.findBorrowing(session, borrowingObjectId);
      if (!borrowing) {
        throw transitionNotFound("PICKUP");
      }
      const retailPriceCents = await pickups.findRetailPriceCents(session, borrowing.referenceId);
      if (retailPriceCents === null) {
        throw new Error("Reference not found while confirming a pickup");
      }
      const loanDueDate = dueDate(now);
      const updated = await pickups.markPickedUp(session, liveHoldFilter(borrowingObjectId, now), {
        pickedUpAt: now,
        dueDate: loanDueDate,
        purchaseDay: purchaseDay(loanDueDate, retailPriceCents),
        retailPriceCents,
      });
      if (!updated) {
        throw explainMissedTransition("PICKUP", borrowing, now);
      }
      return updated;
    });
    return toBorrowingView(pickedUp, now);
  };
}
