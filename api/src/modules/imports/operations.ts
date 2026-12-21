import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import {
  anomaliesQuerySchema,
  importAnomalyPageSchema,
  importRunPageSchema,
  importRunViewSchema,
  runIdParamsSchema,
  runsQuerySchema,
} from "./schemas";
import { RUN_NOT_FOUND_MESSAGE } from "./service";

export const listImportRunsOperation = defineOperation({
  method: "get",
  path: "/",
  summary: "List the import runs",
  description: "Answers the runs of the catalogue import, newest first, 20 per page through the cursor.",
  access: "librarian",
  query: runsQuerySchema,
  success: { status: 200, description: "A page of import runs", schema: importRunPageSchema },
  errorStatuses: [400],
});

export const getImportRunOperation = defineOperation({
  method: "get",
  path: "/:runId",
  summary: "Read an import run",
  description: "Answers the counters of one import run, with the number of anomalies of each kind.",
  access: "librarian",
  params: runIdParamsSchema,
  notFoundMessage: RUN_NOT_FOUND_MESSAGE,
  success: { status: 200, description: "The import run", schema: importRunViewSchema },
  errorStatuses: [404],
});

export const listImportAnomaliesOperation = defineOperation({
  method: "get",
  path: "/:runId/anomalies",
  summary: "List the anomalies of an import run",
  description:
    "Answers the anomalies of one kind of the run, 50 per page in the order they were recorded, through the cursor. The kind is required.",
  access: "librarian",
  params: runIdParamsSchema,
  query: anomaliesQuerySchema,
  notFoundMessage: RUN_NOT_FOUND_MESSAGE,
  success: { status: 200, description: "A page of anomalies", schema: importAnomalyPageSchema },
  errorStatuses: [400, 404],
});

export const importsManifest: ModuleManifest = {
  basePath: "/api/v1/imports",
  operations: [listImportRunsOperation, getImportRunOperation, listImportAnomaliesOperation],
};
