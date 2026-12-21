import { Types } from "mongoose";
import type { AnomalyKind } from "#src/modules/catalogue/import/anomaly-kinds";
import type { ImportRunRecord } from "#src/modules/catalogue/import/import-run-model";
import { AppError } from "#src/shared/errors/app-error";
import {
  decodeAnomalyCursor,
  decodeRunCursor,
  encodeAnomalyCursor,
  encodeRunCursor,
} from "./cursors";
import type { ImportsRepository, StoredImportAnomaly } from "./repository";
import type { ImportAnomalyPage, ImportAnomalyView, ImportRunPage, ImportRunView } from "./schemas";

export const RUNS_PAGE_SIZE = 20;
export const ANOMALIES_PAGE_SIZE = 50;

export interface ImportsService {
  listRuns(query: { cursor?: string | undefined }): Promise<ImportRunPage>;
  getRun(runId: string): Promise<ImportRunView>;
  listAnomalies(runId: string, query: { kind: AnomalyKind; cursor?: string | undefined }): Promise<ImportAnomalyPage>;
}

export const RUN_NOT_FOUND_MESSAGE = "Import run not found";

const runNotFound = (): AppError => new AppError("NOT_FOUND", 404, RUN_NOT_FOUND_MESSAGE);

function toRunView(run: ImportRunRecord): ImportRunView {
  return {
    id: run._id.toHexString(),
    source: run.source,
    status: run.status,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt === null ? null : run.finishedAt.toISOString(),
    recordsRead: run.recordsRead,
    inserted: run.inserted,
    existing: run.existing,
    skipped: run.skipped,
    anomaliesByKind: { ...run.anomaliesByKind },
  };
}

function toAnomalyView(anomaly: StoredImportAnomaly): ImportAnomalyView {
  return {
    id: anomaly._id.toHexString(),
    kind: anomaly.kind,
    line: anomaly.line,
    rowId: anomaly.rowId,
    isbn: anomaly.isbn,
    detail: anomaly.detail,
  };
}

function pageOf<Row, View>(
  fetched: Row[],
  pageSize: number,
  toView: (row: Row) => View,
  cursorOf: (row: Row) => string,
): { items: View[]; nextCursor: string | null } {
  const rows = fetched.slice(0, pageSize);
  const lastRow = rows.at(-1);
  const hasMore = fetched.length > pageSize;
  return { items: rows.map(toView), nextCursor: hasMore && lastRow ? cursorOf(lastRow) : null };
}

export function createImportsService(repository: ImportsRepository): ImportsService {
  const requireRun = async (runId: string) => {
    const run = await repository.findRun(new Types.ObjectId(runId));
    if (!run) {
      throw runNotFound();
    }
    return run;
  };

  return {
    async listRuns({ cursor }) {
      const after = cursor === undefined ? null : decodeRunCursor(cursor);
      const fetched = await repository.findRunPage(after, RUNS_PAGE_SIZE + 1);
      return pageOf(fetched, RUNS_PAGE_SIZE, toRunView, (run) =>
        encodeRunCursor({ startedAt: run.startedAt, id: run._id }),
      );
    },

    async getRun(runId) {
      return toRunView(await requireRun(runId));
    },

    async listAnomalies(runId, { kind, cursor }) {
      const run = await requireRun(runId);
      const after = cursor === undefined ? null : decodeAnomalyCursor(cursor);
      const fetched = await repository.findAnomalyPage(run._id, kind, after, ANOMALIES_PAGE_SIZE + 1);
      return pageOf(fetched, ANOMALIES_PAGE_SIZE, toAnomalyView, (anomaly) => encodeAnomalyCursor(anomaly._id));
    },
  };
}
