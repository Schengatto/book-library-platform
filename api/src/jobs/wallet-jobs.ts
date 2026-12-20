import type { JobQueue } from "#src/shared/queue/job-queue";
import { createLateFeeJobs, type LateFeeJobDependencies } from "./late-fee-job";

export const LATE_FEES_SCHEDULER = "late-fees";
export const PURCHASE_SCHEDULER = "purchase";

export const RECONCILE_LATE_FEES_JOB = "reconcile-late-fees";
export const PURCHASE_LOANS_JOB = "purchase-loans";

export const WALLET_JOBS_INTERVAL_MS = 300_000;

export async function registerWalletJobs(queue: JobQueue, dependencies: LateFeeJobDependencies): Promise<void> {
  const { reconcileOverdueLoans, purchaseDueLoans } = createLateFeeJobs(dependencies);
  queue.handle("scheduled", RECONCILE_LATE_FEES_JOB, async () => {
    await reconcileOverdueLoans();
  });
  queue.handle("scheduled", PURCHASE_LOANS_JOB, async () => {
    await purchaseDueLoans();
  });
  await queue.schedule("scheduled", LATE_FEES_SCHEDULER, WALLET_JOBS_INTERVAL_MS, RECONCILE_LATE_FEES_JOB);
  await queue.schedule("scheduled", PURCHASE_SCHEDULER, WALLET_JOBS_INTERVAL_MS, PURCHASE_LOANS_JOB);
}
