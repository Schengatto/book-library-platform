import type { Connection, Types } from "mongoose";
import type { Logger } from "#src/shared/logging/logger";
import type { AnomalyCounts, AnomalyDraft } from "./anomaly-kinds";
import { IMPORT_ANOMALY_MODEL } from "./import-anomaly-model";

export interface AnomalyRecorder {
  record(draft: AnomalyDraft): void;
  flush(): Promise<void>;
  countsByKind(): AnomalyCounts;
}

export function createAnomalyRecorder(connection: Connection, logger: Logger, runId: Types.ObjectId): AnomalyRecorder {
  let buffer: (AnomalyDraft & { runId: Types.ObjectId })[] = [];
  const counts: AnomalyCounts = {};

  return {
    record(draft) {
      counts[draft.kind] = (counts[draft.kind] ?? 0) + 1;
      buffer.push({ runId, ...draft });
      logger.warn({ runId, ...draft }, "Import anomaly");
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
