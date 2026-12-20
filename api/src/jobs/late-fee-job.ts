import type { Connection, Types } from "mongoose";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { reconcileLateFees } from "#src/modules/wallet/application/reconcile-late-fees";
import { createLoanBatchRepository } from "#src/modules/wallet/infrastructure/loan-batch-repository";
import { brusselsDay } from "#src/shared/brussels-time";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";

export const LATE_FEE_BATCH_SIZE = 100;

export interface LateFeeJobDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  logger: Logger;
}

export interface LateFeeJobResult {
  loans: number;
  postedDays: number;
  purchasedLoans: number;
}

export interface LateFeeJobs {
  reconcileOverdueLoans: () => Promise<LateFeeJobResult>;
  purchaseDueLoans: () => Promise<LateFeeJobResult>;
}

type BatchReader = (today: string, limit: number, afterId: Types.ObjectId | null) => Promise<StoredBorrowing[]>;

export function createLateFeeJobs({ connection, businessClock, logger }: LateFeeJobDependencies): LateFeeJobs {
  const batches = createLoanBatchRepository(connection);
  const lateFeeDependencies = { connection, logger };

  const runOverBatches = async (jobName: string, readBatch: BatchReader): Promise<LateFeeJobResult> => {
    const now = businessClock.now();
    const today = brusselsDay(now);
    const failures: unknown[] = [];
    const result: LateFeeJobResult = { loans: 0, postedDays: 0, purchasedLoans: 0 };
    let afterId: Types.ObjectId | null = null;

    for (;;) {
      const batch = await readBatch(today, LATE_FEE_BATCH_SIZE, afterId);
      for (const loan of batch) {
        await connection
          .transaction((session) => reconcileLateFees(lateFeeDependencies, session, loan, now))
          .then(
            ({ postedDays, purchased }) => {
              result.loans += postedDays > 0 ? 1 : 0;
              result.postedDays += postedDays;
              result.purchasedLoans += purchased ? 1 : 0;
            },
            (error: unknown) => {
              failures.push(error);
            },
          );
      }
      const last = batch.at(-1);
      if (!last || batch.length < LATE_FEE_BATCH_SIZE) {
        break;
      }
      afterId = last._id;
    }

    logger.info({ job: jobName, today, ...result, failures: failures.length }, "late fee job finished");
    if (failures.length > 0) {
      throw new AggregateError(failures, `${String(failures.length)} loans failed in ${jobName}`);
    }
    return result;
  };

  return {
    reconcileOverdueLoans: () =>
      runOverBatches("reconcile-late-fees", (today, limit, afterId) => batches.findOverdueLoans(today, limit, afterId)),
    purchaseDueLoans: () =>
      runOverBatches("purchase-loans", (today, limit, afterId) => batches.findPurchasableLoans(today, limit, afterId)),
  };
}
