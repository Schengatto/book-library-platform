import type { Connection } from "mongoose";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { writeHoldExpired } from "#src/modules/circulation/infrastructure/circulation-events";
import { createReleaseRepository, type ExpiryPosition } from "#src/modules/circulation/infrastructure/release-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";
import { releaseCopy } from "./release-copy";

export const EXPIRY_BATCH_SIZE = 100;

export interface ExpireHoldsDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  logger: Logger;
}

export type ExpireHolds = () => Promise<number>;

export function createExpireHolds({ connection, businessClock, logger }: ExpireHoldsDependencies): ExpireHolds {
  const releases = createReleaseRepository(connection);

  const expireOne = (borrowing: StoredBorrowing, now: Date): Promise<boolean> =>
    connection.transaction(async (session) => {
      const member = await releaseCopy({ connection, logger }, session, borrowing, "EXPIRED", now);
      if (!member) {
        return false;
      }
      if (member.email === null) {
        throw new Error("A member without an email cannot hold a copy");
      }
      await writeHoldExpired(connection, session, borrowing, member.email, now);
      return true;
    });

  return async () => {
    const now = businessClock.now();
    const failures: unknown[] = [];
    let expiredCount = 0;
    let position: ExpiryPosition | null = null;

    for (;;) {
      const batch = await releases.findExpiredHolds(now, EXPIRY_BATCH_SIZE, position);
      for (const borrowing of batch) {
        await expireOne(borrowing, now).then(
          (expired) => {
            expiredCount += expired ? 1 : 0;
          },
          (error: unknown) => {
            failures.push(error);
          },
        );
      }
      const last = batch.at(-1);
      if (!last || batch.length < EXPIRY_BATCH_SIZE) {
        break;
      }
      position = { holdExpiresAt: last.holdExpiresAt, id: last._id };
    }

    if (failures.length > 0) {
      throw new AggregateError(failures, `${String(failures.length)} holds failed to expire`);
    }
    return expiredCount;
  };
}
