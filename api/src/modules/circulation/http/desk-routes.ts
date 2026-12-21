import type { BorrowingHistory } from "#src/modules/circulation/application/borrowing-history";
import type { ConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import type { DeskSearch } from "#src/modules/circulation/application/desk-search";
import type { RecordReturn } from "#src/modules/circulation/application/record-return";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import {
  borrowingHistoryOperation,
  confirmPickupOperation,
  deskSearchOperation,
  recordReturnOperation,
} from "./borrowing-operations";

export interface DeskRouteDependencies {
  deskSearch: DeskSearch;
  borrowingHistory: BorrowingHistory;
  confirmPickup: ConfirmPickup;
  recordReturn: RecordReturn;
}

export function createDeskRoutes({
  deskSearch,
  borrowingHistory,
  confirmPickup,
  recordReturn,
}: DeskRouteDependencies): RouteSet {
  const routes = createRouteSet();

  routes.route(deskSearchOperation, async ({ query }, _request, response) => {
    response.set("Cache-Control", "no-store").json(await deskSearch(query));
  });

  routes.route(borrowingHistoryOperation, async ({ query }, _request, response) => {
    response.set("Cache-Control", "no-store").json(await borrowingHistory(query));
  });

  routes.route(confirmPickupOperation, async ({ params }, _request, response) => {
    response.json(await confirmPickup(params.id));
  });

  routes.route(recordReturnOperation, async ({ params }, _request, response) => {
    response.json(await recordReturn(params.id));
  });

  return routes;
}
