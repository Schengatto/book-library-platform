import { Readable } from "node:stream";
import type { Types} from "mongoose";
import { type Connection } from "mongoose";
import { importReferences } from "#src/modules/catalogue/import/import-references";
import { readCsvEntries } from "#src/modules/catalogue/import/read-csv";
import type { BusinessClock, RealClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";
import { createImportLockRepository } from "./import-lock-repository";
import { createImportUploadRepository } from "./import-upload-repository";

export interface RunUploadImportDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  realClock: RealClock;
  logger: Logger;
}

export type RunUploadImport = (runId: Types.ObjectId) => Promise<void>;

export function createRunUploadImport({ connection, businessClock, realClock, logger }: RunUploadImportDependencies): RunUploadImport {
  const locks = createImportLockRepository(connection);
  const uploads = createImportUploadRepository(connection);
  return async (runId) => {
    try {
      if (!(await locks.renew(runId, realClock.now()))) {
        logger.warn({ runId }, "Import lease lost, the uploaded file is discarded");
        return;
      }
      const csv = await uploads.findCsv(runId);
      if (csv === null) {
        logger.warn({ runId }, "Uploaded file not found, nothing to import");
        return;
      }
      const context = { runId, source: "upload", startedAt: businessClock.now(), clock: businessClock } as const;
      await importReferences(connection, readCsvEntries(Readable.from(csv)), logger, context);
    } finally {
      await Promise.all([locks.release(runId), uploads.remove(runId)]);
    }
  };
}
