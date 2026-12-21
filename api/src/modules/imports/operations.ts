import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import {
  anomaliesQuerySchema,
  csvFileSchema,
  importAcceptedSchema,
  importAnomalyPageSchema,
  importRunPageSchema,
  importRunViewSchema,
  runIdParamsSchema,
  runsQuerySchema,
} from "./schemas";
import { RUN_NOT_FOUND_MESSAGE } from "./service";

export const IMPORT_UPLOAD_LIMIT = "5mb";

export const IMPORT_UPLOAD_MEDIA_TYPE = "text/csv";

export const uploadImportOperation = defineOperation({
  method: "post",
  path: "/",
  summary: "Upload a catalogue file",
  description:
    "Takes the CSV file as the raw body with Content-Type text/csv, at most 5 MB, and answers 202 with the id of the run. The worker reads the file and loads the references, so the run appears in the list when the worker starts it. Only one import runs at a time.",
  access: "librarian",
  rawBody: true,
  body: csvFileSchema,
  bodyMediaType: IMPORT_UPLOAD_MEDIA_TYPE,
  success: { status: 202, description: "The file is queued", schema: importAcceptedSchema },
  errorStatuses: [400, 409, 413, 415],
  businessCodes: ["IMPORT_IN_PROGRESS"],
});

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
  operations: [uploadImportOperation, listImportRunsOperation, getImportRunOperation, listImportAnomaliesOperation],
};
