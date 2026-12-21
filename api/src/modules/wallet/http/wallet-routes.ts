import type { WalletQuery } from "#src/modules/wallet/application/wallet-query";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { getWalletOperation } from "./wallet-operations";

export function createWalletRoutes({ getWalletPage, getLateFeeRows }: WalletQuery): RouteSet {
  const routes = createRouteSet();

  routes.route(getWalletOperation, async ({ query: { cursor, lateFeesOf }, currentUser }, _request, response) => {
    const body =
      lateFeesOf === undefined
        ? await getWalletPage(currentUser.id, cursor)
        : await getLateFeeRows(currentUser.id, lateFeesOf, cursor);
    response.set("Cache-Control", "no-store").json(body);
  });

  return routes;
}
