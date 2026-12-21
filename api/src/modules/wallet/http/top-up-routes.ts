import type { CreateTopUp } from "#src/modules/wallet/application/create-top-up";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { createTopUpOperation } from "./wallet-operations";

export function createTopUpRoutes(createTopUp: CreateTopUp): RouteSet {
  const routes = createRouteSet();

  routes.route(createTopUpOperation, async ({ body, currentUser }, _request, response) => {
    response.status(201).json(await createTopUp(currentUser.id, body.amountCents));
  });

  return routes;
}
