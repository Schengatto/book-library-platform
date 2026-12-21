import type { Connection, Types } from "mongoose";
import type { AnomalyKind } from "#src/modules/catalogue/import/anomaly-kinds";
import { IMPORT_ANOMALY_MODEL, type ImportAnomalyRecord } from "#src/modules/catalogue/import/import-anomaly-model";
import { IMPORT_RUN_MODEL, type ImportRunRecord } from "#src/modules/catalogue/import/import-run-model";
import type { RunPosition } from "./cursors";

export type StoredImportAnomaly = ImportAnomalyRecord & { _id: Types.ObjectId };

export interface ImportsRepository {
  findRunPage(after: RunPosition | null, limit: number): Promise<ImportRunRecord[]>;
  findRun(runId: Types.ObjectId): Promise<ImportRunRecord | null>;
  findAnomalyPage(
    runId: Types.ObjectId,
    kind: string,
    after: Types.ObjectId | null,
    limit: number,
  ): Promise<StoredImportAnomaly[]>;
}

export function createImportsRepository(connection: Connection): ImportsRepository {
  const runs = () => connection.model<ImportRunRecord>(IMPORT_RUN_MODEL);
  const anomalies = () => connection.model<ImportAnomalyRecord>(IMPORT_ANOMALY_MODEL);

  return {
    findRunPage(after, limit) {
      const filter = after
        ? {
            $or: [
              { startedAt: { $lt: after.startedAt } },
              { startedAt: after.startedAt, _id: { $lt: after.id } },
            ],
          }
        : {};
      return runs().find(filter).sort({ startedAt: -1, _id: -1 }).limit(limit).lean().exec();
    },

    findRun(runId) {
      return runs().findById(runId).lean().exec();
    },

    findAnomalyPage(runId, kind, after, limit) {
      return anomalies()
        .find({ runId, kind: kind as AnomalyKind, ...(after ? { _id: { $gt: after } } : {}) })
        .sort({ _id: 1 })
        .limit(limit)
        .lean()
        .exec();
    },
  };
}
