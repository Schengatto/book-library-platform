import type { Connection, Types } from "mongoose";
import type { Logger } from "#src/shared/logging/logger";
import type { AnomalyCounts, AnomalyDraft } from "./anomaly-kinds";
import { IMPORT_ANOMALY_MODEL } from "./import-anomaly-model";

export const MAX_STORED_ANOMALIES_PER_RUN = 10_000;
export const MAX_STORED_TEXT_LENGTH = 200;

function truncated(value: string | null): string | null {
  return value === null ? null : value.slice(0, MAX_STORED_TEXT_LENGTH);
}

export interface AnomalyRecorder {
  record(draft: AnomalyDraft): void;
  flush(): Promise<void>;
  countsByKind(): AnomalyCounts;
}

export function createAnomalyRecorder(connection: Connection, logger: Logger, runId: Types.ObjectId): AnomalyRecorder {
  let buffer: (AnomalyDraft & { runId: Types.ObjectId })[] = [];
  const counts: AnomalyCounts = {};
  let storedCount = 0;

  return {
    record(draft) {
      counts[draft.kind] = (counts[draft.kind] ?? 0) + 1;
      if (storedCount >= MAX_STORED_ANOMALIES_PER_RUN) {
        return;
      }
      storedCount += 1;
      const { kind, line } = draft;
      buffer.push({ runId, kind, line, rowId: truncated(draft.rowId), isbn: truncated(draft.isbn), detail: truncated(draft.detail) });
      logger.warn({ runId, kind, line }, "Import anomaly");
    },
    async flush() {
      if (buffer.length === 0) {
        return;
      }
      const documents = buffer;
      buffer = [];
      try {
        await connection.model(IMPORT_ANOMALY_MODEL).insertMany(documents, { ordered: false });
      } catch (error) {
        logger.error({ err: error, runId, lostAnomalies: documents.length }, "Import anomalies could not be recorded");
      }
    },
    countsByKind: () => ({ ...counts }),
  };
}
