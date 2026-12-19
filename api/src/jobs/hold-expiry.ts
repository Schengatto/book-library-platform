import { createExpireHolds, type ExpireHoldsDependencies } from "#src/modules/circulation/application/expire-holds";
import type { JobQueue } from "#src/shared/queue/job-queue";

export const HOLD_EXPIRY_JOB = "hold-expiry";

export const HOLD_EXPIRY_INTERVAL_MS = 30_000;

export async function registerHoldExpiry(queue: JobQueue, dependencies: ExpireHoldsDependencies): Promise<void> {
  const expireHolds = createExpireHolds(dependencies);
  queue.handle("scheduled", HOLD_EXPIRY_JOB, async () => {
    await expireHolds();
  });
  await queue.schedule("scheduled", HOLD_EXPIRY_JOB, HOLD_EXPIRY_INTERVAL_MS, HOLD_EXPIRY_JOB);
}
