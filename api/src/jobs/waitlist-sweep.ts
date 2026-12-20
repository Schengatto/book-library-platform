import type { Connection, Types } from "mongoose";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { serveFreeCopies } from "#src/modules/circulation/application/serve-waitlist";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";
import type { JobQueue } from "#src/shared/queue/job-queue";

export const WAITLIST_SWEEP_JOB = "waitlist-sweep";

export const WAITLIST_SWEEP_INTERVAL_MS = 60_000;

export const WAITLIST_SWEEP_FILTER = {
  waitingCount: { $gt: 0 },
  $expr: { $lt: ["$committed", "$copies"] },
};

export interface WaitlistSweepDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  logger: Logger;
}

export async function runWaitlistSweep({ connection, businessClock, logger }: WaitlistSweepDependencies): Promise<number> {
  const now = businessClock.now();
  const references = connection.model(REFERENCE_MODEL).find(WAITLIST_SWEEP_FILTER).select({ _id: 1 }).lean().cursor();
  let served = 0;

  for await (const { _id } of references as AsyncIterable<{ _id: Types.ObjectId }>) {
    try {
      served += await connection.transaction((session) =>
        serveFreeCopies({ connection, logger }, session, _id, now),
      );
    } catch (error) {
      logger.error({ referenceId: _id.toString(), err: error }, "waitlist sweep failed for a reference");
    }
  }

  if (served > 0) {
    logger.info({ job: WAITLIST_SWEEP_JOB, served }, "waitlist sweep served holds");
  }
  return served;
}

export async function registerWaitlistSweep(queue: JobQueue, dependencies: WaitlistSweepDependencies): Promise<void> {
  queue.handle("scheduled", WAITLIST_SWEEP_JOB, async () => {
    await runWaitlistSweep(dependencies);
  });
  await queue.schedule("scheduled", WAITLIST_SWEEP_JOB, WAITLIST_SWEEP_INTERVAL_MS, WAITLIST_SWEEP_JOB);
}
