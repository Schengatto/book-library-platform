import type { Connection } from "mongoose";
import { streamReferencesToServe } from "#src/modules/circulation/infrastructure/references-to-serve";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";
import { serveFreeCopies } from "./serve-waitlist";

export interface SweepWaitlistDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  logger: Logger;
}

export type SweepWaitlist = () => Promise<number>;

export function createSweepWaitlist({ connection, businessClock, logger }: SweepWaitlistDependencies): SweepWaitlist {
  return async () => {
    const now = businessClock.now();
    const failures: unknown[] = [];
    let servedCount = 0;

    for await (const { _id } of streamReferencesToServe(connection)) {
      await connection
        .transaction((session) => serveFreeCopies({ connection, logger }, session, _id, now))
        .then(
          (served) => {
            servedCount += served;
          },
          (error: unknown) => {
            logger.error({ referenceId: _id.toString(), err: error }, "waitlist sweep failed for a reference");
            failures.push(error);
          },
        );
    }

    if (failures.length > 0) {
      throw new AggregateError(failures, `${String(failures.length)} references failed to be served`);
    }
    return servedCount;
  };
}
