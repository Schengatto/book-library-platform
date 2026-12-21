import { z } from "zod";
import { ANOMALY_KINDS } from "#src/modules/catalogue/import/anomaly-kinds";
import { OBJECT_ID_PATTERN } from "#src/shared/db/object-id";

const cursorQuery = z.string().min(1).max(600);

export const runIdParamsSchema = z.object({ runId: z.string().regex(OBJECT_ID_PATTERN) }).strict();

export const runsQuerySchema = z.object({ cursor: cursorQuery.optional() }).strict();

export const anomaliesQuerySchema = z
  .object({ kind: z.enum(ANOMALY_KINDS), cursor: cursorQuery.optional() })
  .strict();

export const importRunViewSchema = z
  .strictObject({
    id: z.string(),
    source: z.string(),
    status: z.enum(["RUNNING", "COMPLETED", "ABORTED"]),
    startedAt: z.iso.datetime(),
    finishedAt: z.iso.datetime().nullable(),
    recordsRead: z.int(),
    inserted: z.int(),
    existing: z.int(),
    skipped: z.int(),
    anomaliesByKind: z.record(z.string(), z.int()),
  })
  .meta({ id: "ImportRun" });

export const csvFileSchema = z.string().meta({ format: "binary", description: "The CSV file, at most 5 MB" });

export const importAcceptedSchema = z.strictObject({ runId: z.string() }).meta({ id: "ImportAccepted" });

export const importRunPageSchema = z
  .strictObject({ items: z.array(importRunViewSchema), nextCursor: z.string().nullable() })
  .meta({ id: "ImportRunPage" });

export const importAnomalyViewSchema = z
  .strictObject({
    id: z.string(),
    kind: z.string(),
    line: z.int(),
    rowId: z.string().nullable(),
    isbn: z.string().nullable(),
    detail: z.string().nullable(),
  })
  .meta({ id: "ImportAnomaly" });

export const importAnomalyPageSchema = z
  .strictObject({ items: z.array(importAnomalyViewSchema), nextCursor: z.string().nullable() })
  .meta({ id: "ImportAnomalyPage" });

export type ImportRunView = z.infer<typeof importRunViewSchema>;
export type ImportRunPage = z.infer<typeof importRunPageSchema>;
export type ImportAnomalyView = z.infer<typeof importAnomalyViewSchema>;
export type ImportAnomalyPage = z.infer<typeof importAnomalyPageSchema>;
