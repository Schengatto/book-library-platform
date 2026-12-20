import { Types, type Connection } from "mongoose";
import { toBorrowingView, type BorrowingView } from "#src/modules/circulation/infrastructure/borrowing-view";
import { reconcileMemberLateFees } from "#src/modules/wallet/application/reconcile-member-late-fees";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { isObjectIdString } from "#src/shared/db/object-id";
import { AppError } from "#src/shared/errors/app-error";
import type { Logger } from "#src/shared/logging/logger";
import { createHold } from "./create-hold";
import { holdRefusalError } from "./hold-refusal-error";
import { HoldRefused } from "./hold-refused";

export interface PlaceHoldDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  logger: Logger;
}

export type PlaceHold = (memberId: string, referenceId: string) => Promise<BorrowingView>;

export function createPlaceHold({ connection, businessClock, logger }: PlaceHoldDependencies): PlaceHold {
  return async (memberId, referenceId) => {
    if (!isObjectIdString(referenceId)) {
      throw new AppError("NOT_FOUND", 404, "Reference not found");
    }
    const now = businessClock.now();
    try {
      const memberObjectId = new Types.ObjectId(memberId);
      const borrowing = await connection.transaction(async (session) => {
        await reconcileMemberLateFees({ connection, logger }, session, memberObjectId, now);
        return createHold(connection, session, {
          memberId: memberObjectId,
          referenceId: new Types.ObjectId(referenceId),
          source: "ONLINE",
          now,
        });
      });
      return toBorrowingView(borrowing, now);
    } catch (error) {
      throw error instanceof HoldRefused ? holdRefusalError(error.refusal) : error;
    }
  };
}
