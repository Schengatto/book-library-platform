import type { Connection } from "mongoose";
import { brusselsYear } from "#src/shared/brussels-time";
import type { Logger } from "#src/shared/logging/logger";
import { createAnomalyRecorder, type AnomalyRecorder } from "./anomaly-recorder";
import { createBatchWriter } from "./batch-writer";
import { createEmptySummary, type ImportContext, type ImportSummary } from "./import-summary";
import { intakeEntry } from "./intake-entry";
import type { CsvEntry } from "./read-csv";
import { finishRun, startRun } from "./run-recorder";

export { REFERENCES_PER_BULK_WRITE } from "./batch-writer";
export type { ImportContext, ImportSummary } from "./import-summary";

const ABORT_DETAIL = "The import stopped on an internal error";

async function closeRun(
  connection: Connection,
  logger: Logger,
  context: ImportContext,
  anomalies: AnomalyRecorder,
  summary: ImportSummary,
  status: "COMPLETED" | "ABORTED",
): Promise<void> {
  await anomalies.flush();
  summary.anomaliesByKind = anomalies.countsByKind();
  await finishRun(connection, logger, context, status, summary);
}

export async function importReferences(
  connection: Connection,
  entries: AsyncIterable<CsvEntry>,
  logger: Logger,
  context: ImportContext,
): Promise<ImportSummary> {
  const summary = createEmptySummary();
  const anomalies = createAnomalyRecorder(connection, logger, context.runId);
  const writer = createBatchWriter(connection, summary, anomalies, logger);
  const intake = {
    summary,
    anomalies,
    writer,
    importedAt: context.startedAt,
    currentYear: brusselsYear(context.clock.now()),
    acceptedIsbns: new Set<string>(),
  };
  await startRun(connection, logger, context);
  try {
    for await (const entry of entries) {
      await intakeEntry(entry, intake);
    }
    await writer.finish();
  } catch (error) {
    await writer.abandon();
    logger.error({ err: error, runId: context.runId }, "Import aborted");
    anomalies.record({ kind: "IMPORT_ABORTED", rowId: null, line: 0, isbn: null, detail: ABORT_DETAIL });
    await closeRun(connection, logger, context, anomalies, summary, "ABORTED");
    throw error;
  }
  await closeRun(connection, logger, context, anomalies, summary, "COMPLETED");
  logger.info({ runId: context.runId, ...summary }, "References imported");
  return summary;
}
