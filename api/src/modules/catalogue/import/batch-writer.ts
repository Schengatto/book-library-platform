import { mongo, type AnyBulkWriteOperation, type Connection } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import type { AnomalyRecorder } from "./anomaly-recorder";
import type { ImportSummary } from "./import-summary";

// References sent in one unordered bulk write.
export const BATCH_SIZE = 1000;
// Bulk writes in flight at once during an import.
const CONCURRENT_BATCHES = 4;

export interface RowOrigin {
  rowId: string | null;
  line: number;
  isbn: string;
}

export interface PendingWrite {
  operation: AnyBulkWriteOperation<ReferenceRecord>;
  origin: RowOrigin;
}

export interface BatchWriter {
  add(write: PendingWrite): Promise<void>;
  finish(): Promise<void>;
  abandon(): Promise<void>;
}

interface WriteCounts {
  upsertedCount: number;
  matchedCount: number;
}

function addCounts(summary: ImportSummary, counts: WriteCounts): void {
  summary.inserted += counts.upsertedCount;
  summary.existing += counts.matchedCount;
}

function recordWriteFailures(error: mongo.MongoBulkWriteError, writes: PendingWrite[], summary: ImportSummary, anomalies: AnomalyRecorder): void {
  const failuresByIndex = new Map([error.writeErrors].flat().map((writeError) => [writeError.index, writeError]));
  for (const [index, { origin }] of writes.entries()) {
    const writeError = failuresByIndex.get(index);
    if (!writeError) {
      continue;
    }
    const { rowId, line, isbn } = origin;
    summary.skipped += 1;
    anomalies.record({ kind: "WRITE_FAILED", rowId, line, isbn, detail: `${String(writeError.code)}: ${writeError.errmsg ?? ""}` });
  }
}

async function writeBatch(connection: Connection, writes: PendingWrite[], summary: ImportSummary, anomalies: AnomalyRecorder): Promise<void> {
  const operations = writes.map((write) => write.operation);
  try {
    const result = await connection.model(REFERENCE_MODEL).bulkWrite(operations, { ordered: false, timestamps: false });
    addCounts(summary, result);
  } catch (error) {
    if (!(error instanceof mongo.MongoBulkWriteError) || [error.writeErrors].flat().length === 0) {
      throw error;
    }
    addCounts(summary, error.result);
    recordWriteFailures(error, writes, summary, anomalies);
  }
}

async function writeBatchAndFlush(
  connection: Connection,
  writes: PendingWrite[],
  summary: ImportSummary,
  anomalies: AnomalyRecorder,
): Promise<void> {
  try {
    await writeBatch(connection, writes, summary, anomalies);
  } finally {
    await anomalies.flush();
  }
}

export function createBatchWriter(connection: Connection, summary: ImportSummary, anomalies: AnomalyRecorder): BatchWriter {
  let pending: PendingWrite[] = [];
  let inFlight: Promise<void>[] = [];

  const dispatch = (): void => {
    if (pending.length === 0) {
      return;
    }
    inFlight.push(writeBatchAndFlush(connection, pending, summary, anomalies));
    pending = [];
  };

  const settleInFlight = async (): Promise<PromiseRejectedResult | undefined> => {
    const outcomes = await Promise.allSettled(inFlight);
    inFlight = [];
    return outcomes.find((outcome) => outcome.status === "rejected");
  };

  const settleOrThrow = async (): Promise<void> => {
    const failure = await settleInFlight();
    if (failure) {
      throw failure.reason;
    }
  };

  return {
    async add(write) {
      pending.push(write);
      if (pending.length === BATCH_SIZE) {
        dispatch();
      }
      if (inFlight.length === CONCURRENT_BATCHES) {
        await settleOrThrow();
      }
    },
    async finish() {
      dispatch();
      await settleOrThrow();
    },
    async abandon() {
      await settleInFlight();
    },
  };
}
