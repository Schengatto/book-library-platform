import type { PayWithMockProvider } from "#src/modules/wallet/application/mock-provider";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { payWithMockProviderOperation } from "./wallet-operations";

export function createMockProviderRoutes(payWithMockProvider: PayWithMockProvider): RouteSet {
  const routes = createRouteSet();

  routes.route(payWithMockProviderOperation, async ({ params, currentUser }, _request, response) => {
    response.json(await payWithMockProvider(currentUser.id, params.paymentId));
  });

  return routes;
}
