import type { Connection } from "mongoose";
import type { Logger } from "#src/shared/logging/logger";
import { IMPORT_RUN_MODEL, type ImportRunStatus } from "./import-run-model";
import type { ImportContext, ImportSummary } from "./import-summary";

export async function startRun(connection: Connection, logger: Logger, context: ImportContext): Promise<void> {
  try {
    await connection.model(IMPORT_RUN_MODEL).create({
      _id: context.runId,
      source: context.source,
      startedAt: context.startedAt,
      finishedAt: null,
      status: "RUNNING",
    });
  } catch (error) {
    logger.error({ err: error, runId: context.runId }, "Import run could not be recorded");
  }
}

export async function finishRun(
  connection: Connection,
  logger: Logger,
  context: ImportContext,
  status: ImportRunStatus,
  summary: ImportSummary,
): Promise<void> {
  try {
    await connection
      .model(IMPORT_RUN_MODEL)
      .updateOne({ _id: context.runId }, { $set: { ...summary, status, finishedAt: context.clock.now() } });
  } catch (error) {
    logger.error({ err: error, runId: context.runId, status, summary }, "Import run could not be closed");
  }
}
