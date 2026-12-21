import { defineOperation } from "#src/shared/http/route-set/operation";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import type { OpenApiDocument } from "./build-document";

export const openApiDocumentBasePath = "/api/v1/openapi.json";

const readOpenApiDocumentOperation = defineOperation({
  method: "get",
  path: "/",
  summary: "Read the OpenAPI document of the api",
  access: "public",
  success: { status: 200, description: "The OpenAPI 3.1 document" },
  errorStatuses: [],
});

export function openApiRoutes(document: OpenApiDocument): RouteSet {
  const routes = createRouteSet();
  routes.route(readOpenApiDocumentOperation, (_input, _request, response) => {
    response.json(document);
  });
  return routes;
}
