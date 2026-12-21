import { Types } from "mongoose";
import { z } from "zod";
import { CATALOGUE_IMPORT_JOB } from "#src/modules/imports/upload-service";
import { createRunUploadImport, type RunUploadImportDependencies } from "#src/modules/imports/run-upload-import";
import { OBJECT_ID_PATTERN } from "#src/shared/db/object-id";
import type { JobQueue } from "#src/shared/queue/job-queue";

const catalogueImportPayloadSchema = z.strictObject({ runId: z.string().regex(OBJECT_ID_PATTERN) });

export function registerCatalogueImport(queue: JobQueue, dependencies: RunUploadImportDependencies): void {
  const runUploadImport = createRunUploadImport(dependencies);
  queue.handle("scheduled", CATALOGUE_IMPORT_JOB, async (payload) => {
    const { runId } = catalogueImportPayloadSchema.parse(payload);
    await runUploadImport(new Types.ObjectId(runId));
  });
}
