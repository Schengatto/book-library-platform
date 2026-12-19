import type { Connection } from "mongoose";
import type { ViewerStatusLookup } from "#src/modules/catalogue/viewer-status";
import { effectiveStatus } from "#src/modules/circulation/domain/effective-status";
import { createHoldRepository } from "#src/modules/circulation/infrastructure/hold-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isObjectIdString } from "#src/shared/db/object-id";

export interface ViewerStatusDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export function createViewerStatusLookup({ connection, businessClock }: ViewerStatusDependencies): ViewerStatusLookup {
  const holds = createHoldRepository(connection);

  return {
    async findViewerStatus(viewer, referenceId) {
      if (viewer.role !== "MEMBER" || !isObjectIdString(referenceId)) {
        return { myBorrowing: null };
      }
      const borrowing = await holds.findActiveBorrowing(viewer.id, referenceId);
      if (!borrowing) {
        return { myBorrowing: null };
      }
      return {
        myBorrowing: {
          id: borrowing._id.toHexString(),
          status: effectiveStatus(borrowing, businessClock.now()),
          holdExpiresAt: borrowing.holdExpiresAt.toISOString(),
          dueDate: borrowing.dueDate,
        },
      };
    },
  };
}
