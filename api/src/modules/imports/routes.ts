import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import {
  getImportRunOperation,
  listImportAnomaliesOperation,
  listImportRunsOperation,
} from "./operations";
import type { ImportsService } from "./service";

export function createImportsRoutes(service: ImportsService): RouteSet {
  const routes = createRouteSet();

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
