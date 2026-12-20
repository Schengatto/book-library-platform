import { Types, type Connection } from "mongoose";
import type { ViewerStatus, ViewerStatusLookup } from "#src/modules/catalogue/viewer-status";
import { effectiveStatus } from "#src/modules/circulation/domain/effective-status";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { createHoldRepository } from "#src/modules/circulation/infrastructure/hold-repository";
import { createWaitlistReads } from "#src/modules/circulation/infrastructure/waitlist-reads";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isObjectIdString } from "#src/shared/db/object-id";

export interface ViewerStatusDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

const NO_VIEWER_STATUS: ViewerStatus = { myBorrowing: null, myWaitlist: null };

export function createViewerStatusLookup({ connection, businessClock }: ViewerStatusDependencies): ViewerStatusLookup {
  const holds = createHoldRepository(connection);
  const waitlist = createWaitlistReads(connection);

  const toMyBorrowing = (borrowing: StoredBorrowing | null): ViewerStatus["myBorrowing"] =>
    borrowing && {
      id: borrowing._id.toHexString(),
      status: effectiveStatus(borrowing, businessClock.now()),
      holdExpiresAt: borrowing.holdExpiresAt.toISOString(),
      dueDate: borrowing.dueDate,
    };

  return {
    async findViewerStatus(viewer, referenceId) {
      if (viewer.role !== "MEMBER" || !isObjectIdString(referenceId)) {
        return NO_VIEWER_STATUS;
      }
      const [borrowing, entry] = await Promise.all([
        holds.findActiveBorrowing(viewer.id, referenceId),
        waitlist.findWaiting(new Types.ObjectId(viewer.id), new Types.ObjectId(referenceId)),
      ]);
      return {
        myBorrowing: toMyBorrowing(borrowing),
        myWaitlist: entry ? { position: await waitlist.positionOf(null, entry) } : null,
      };
    },
  };
}
