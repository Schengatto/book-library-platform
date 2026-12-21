import express from "express";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import {
  IMPORT_UPLOAD_LIMIT,
  IMPORT_UPLOAD_MEDIA_TYPE,
  getImportRunOperation,
  listImportAnomaliesOperation,
  listImportRunsOperation,
  uploadImportOperation,
} from "./operations";
import type { ImportsService } from "./service";
import type { UploadService } from "./upload-service";

export function createImportsRoutes(service: ImportsService, uploadService: UploadService): RouteSet {
  const routes = createRouteSet();

  routes.route(
    uploadImportOperation,
    async (_input, request, response) => {
      const rawBody: unknown = request.body;
      const accepted = await uploadService.upload(Buffer.isBuffer(rawBody) ? rawBody : Buffer.alloc(0));
      response.status(202).json(accepted);
    },
    { beforeParse: [express.raw({ type: IMPORT_UPLOAD_MEDIA_TYPE, limit: IMPORT_UPLOAD_LIMIT })] },
  );

  routes.route(listImportRunsOperation, async ({ query }, _request, response) => {
    response.set("Cache-Control", "no-store").json(await service.listRuns(query));
  });

  routes.route(getImportRunOperation, async ({ params }, _request, response) => {
    response.set("Cache-Control", "no-store").json(await service.getRun(params.runId));
  });

  routes.route(listImportAnomaliesOperation, async ({ params, query }, _request, response) => {
    response.set("Cache-Control", "no-store").json(await service.listAnomalies(params.runId, query));
  });

  return routes;
}
