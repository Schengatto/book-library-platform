import { createSweepWaitlist, type SweepWaitlistDependencies } from "#src/modules/circulation/application/sweep-waitlist";
import type { JobQueue } from "#src/shared/queue/job-queue";

export const WAITLIST_SWEEP_JOB = "waitlist-sweep";

export const WAITLIST_SWEEP_INTERVAL_MS = 60_000;

export async function registerWaitlistSweep(queue: JobQueue, dependencies: SweepWaitlistDependencies): Promise<void> {
  const sweepWaitlist = createSweepWaitlist(dependencies);
  queue.handle("scheduled", WAITLIST_SWEEP_JOB, async () => {
    await sweepWaitlist();
  });
  await queue.schedule("scheduled", WAITLIST_SWEEP_JOB, WAITLIST_SWEEP_INTERVAL_MS, WAITLIST_SWEEP_JOB);
}
