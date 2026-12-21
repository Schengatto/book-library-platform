import type { PlaceHold } from "#src/modules/circulation/application/place-hold";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { placeHoldOperation } from "./reference-operations";

export function createHoldRoutes(placeHold: PlaceHold): RouteSet {
  const routes = createRouteSet();

  routes.route(placeHoldOperation, async ({ params, currentUser }, _request, response) => {
    response.status(201).json(await placeHold(currentUser.id, params.id));
  });

  return routes;
}
