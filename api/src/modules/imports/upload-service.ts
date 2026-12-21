import { Types, type Connection } from "mongoose";
import { AppError } from "#src/shared/errors/app-error";
import type { RealClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";
import type { JobQueue } from "#src/shared/queue/job-queue";
import { createImportLockRepository, type ImportLockRepository } from "./import-lock-repository";
import { createImportUploadRepository, type ImportUploadRepository } from "./import-upload-repository";

export const CATALOGUE_IMPORT_JOB = "catalogue-import";

export interface UploadServiceDependencies {
  connection: Connection;
  realClock: RealClock;
  jobQueue: JobQueue;
  logger: Logger;
}

export interface UploadService {
  upload(csv: Buffer): Promise<{ runId: string }>;
}

const EMPTY_FILE_MESSAGE = "The file is empty";
const IMPORT_IN_PROGRESS_MESSAGE = "An import is already running";

async function holdLockAndStore(
  { connection, realClock }: UploadServiceDependencies,
  locks: ImportLockRepository,
  uploads: ImportUploadRepository,
  runId: Types.ObjectId,
  csv: Buffer,
): Promise<void> {
  const now = realClock.now();
  await connection.transaction(async (session) => {
    if (!(await locks.acquire(runId, now, session))) {
      const holder = await locks.findHolderRunId();
      throw new AppError("IMPORT_IN_PROGRESS", 409, IMPORT_IN_PROGRESS_MESSAGE, { runId: holder?.toHexString() ?? null });
    }
    await uploads.insert(runId, csv, now, session);
  });
}

export function createUploadService(dependencies: UploadServiceDependencies): UploadService {
  const { connection, jobQueue, logger } = dependencies;
  const locks = createImportLockRepository(connection);
  const uploads = createImportUploadRepository(connection);

  async function enqueueOrRollBack(runId: Types.ObjectId): Promise<void> {
    try {
      await jobQueue.enqueue("scheduled", CATALOGUE_IMPORT_JOB, { runId: runId.toHexString() }, { jobId: `catalogue-import-${runId.toHexString()}`, attempts: 1 });
    } catch (error) {
      logger.error({ err: error, runId }, "Catalogue import could not be queued");
      await Promise.all([locks.release(runId), uploads.remove(runId)]);
      throw error;
    }
  }

  return {
    async upload(csv) {
      if (csv.length === 0) {
        throw new AppError("VALIDATION_ERROR", 400, EMPTY_FILE_MESSAGE);
      }
      const runId = new Types.ObjectId();
      await holdLockAndStore(dependencies, locks, uploads, runId, csv);
      await enqueueOrRollBack(runId);
      return { runId: runId.toHexString() };
    },
  };
}
