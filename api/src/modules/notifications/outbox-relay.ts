import type { Connection } from "mongoose";
import type { RealClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";
import type { JobQueue } from "#src/shared/queue/job-queue";
import { jobIdFromEventKey } from "./message-id";
import {
  createOutboxRelayRepository,
  type PendingOutboxRow,
  type StaleQueuedOutboxRow,
} from "./outbox-relay-repository";
import { errorCode, errorName } from "./send-error";

export const EMAIL_SEND_JOB = "send";

const RELAY_BATCH_SIZE = 100;
const QUEUED_ROW_STALE_AFTER_MS = 600_000;

export interface RelayOutboxDependencies {
  connection: Connection;
  jobQueue: JobQueue;
  realClock: RealClock;
  logger: Logger;
}

export function createRelayOutbox({ connection, jobQueue, realClock, logger }: RelayOutboxDependencies) {
  const repository = createOutboxRelayRepository(connection);

  async function addToQueue(row: PendingOutboxRow): Promise<boolean> {
    try {
      await jobQueue.enqueue(
        "emails",
        EMAIL_SEND_JOB,
        { outboxId: row._id.toString() },
        { jobId: jobIdFromEventKey(row.eventKey) },
      );
      return true;
    } catch (error) {
      logger.warn(
        {
          outboxId: row._id.toString(),
          eventKey: row.eventKey,
          errorName: errorName(error),
          errorCode: errorCode(error),
        },
        "outbox relay could not add a job, run stopped",
      );
      return false;
    }
  }

  async function relayRows<Row extends PendingOutboxRow>(
    rows: Row[],
    markAdded: (row: Row) => Promise<void>,
  ): Promise<boolean> {
    for (const row of rows) {
      if (!(await addToQueue(row))) return false;
      await markAdded(row);
    }
    return true;
  }

  async function relayPendingRows(): Promise<boolean> {
    const rows = await repository.findPendingRows(RELAY_BATCH_SIZE);
    return relayRows(rows, (row) => repository.markQueued(row._id, realClock.now()));
  }

  async function relayStaleQueuedRows(): Promise<void> {
    const staleBefore = new Date(realClock.now().getTime() - QUEUED_ROW_STALE_AFTER_MS);
    const rows = await repository.findStaleQueuedRows(staleBefore, RELAY_BATCH_SIZE);
    await relayRows<StaleQueuedOutboxRow>(rows, (row) =>
      repository.markRequeued(row._id, row.enqueuedAt, realClock.now()),
    );
  }

  return async function relayOutbox(): Promise<void> {
    if (!(await relayPendingRows())) return;
    await relayStaleQueuedRows();
  };
}
