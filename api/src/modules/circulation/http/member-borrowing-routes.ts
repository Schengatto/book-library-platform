import type { CancelHold } from "#src/modules/circulation/application/cancel-hold";
import type { ListMemberBorrowings } from "#src/modules/circulation/application/member-borrowings";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { cancelHoldOperation, listMemberBorrowingsOperation } from "./borrowing-operations";

export interface MemberBorrowingRouteDependencies {
  listMemberBorrowings: ListMemberBorrowings;
  cancelHold: CancelHold;
}

export function createMemberBorrowingRoutes({ listMemberBorrowings, cancelHold }: MemberBorrowingRouteDependencies): RouteSet {
  const routes = createRouteSet();

  routes.route(listMemberBorrowingsOperation, async ({ query, currentUser }, _request, response) => {
    response.json(await listMemberBorrowings(currentUser.id, query.cursor));
  });

  routes.route(cancelHoldOperation, async ({ params, currentUser }, _request, response) => {
    response.json(await cancelHold(currentUser.id, params.id));
  });

  return routes;
}
