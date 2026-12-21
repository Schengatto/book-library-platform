import { dirname } from "node:path";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { setApiDocsContentSecurityPolicy } from "./content-security-policy";
import { readSwaggerInitializerOperation } from "./operations";
import { swaggerInitializerScript } from "./swagger-initializer";

const swaggerUiDistDirectory = dirname(require.resolve("swagger-ui-dist/package.json"));

export function apiDocsRoutes(): RouteSet {
  const routes = createRouteSet();
  routes.route(
    readSwaggerInitializerOperation,
    (_input, _request, response) => {
      response.type("text/javascript").send(swaggerInitializerScript);
    },
    { beforeParse: [setApiDocsContentSecurityPolicy] },
  );
  routes.serveStatic(swaggerUiDistDirectory, [setApiDocsContentSecurityPolicy]);
  return routes;
}
