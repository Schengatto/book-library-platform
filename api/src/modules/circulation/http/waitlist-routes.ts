import type { JoinWaitlist } from "#src/modules/circulation/application/join-waitlist";
import type { LeaveWaitlist } from "#src/modules/circulation/application/leave-waitlist";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { joinWaitlistOperation, leaveWaitlistOperation } from "./reference-operations";

export interface WaitlistRouteDependencies {
  joinWaitlist: JoinWaitlist;
  leaveWaitlist: LeaveWaitlist;
}

export function createWaitlistRoutes({ joinWaitlist, leaveWaitlist }: WaitlistRouteDependencies): RouteSet {
  const routes = createRouteSet();

  routes.route(joinWaitlistOperation, async ({ params, currentUser }, _request, response) => {
    response.status(201).json(await joinWaitlist(currentUser.id, params.id));
  });

  routes.route(leaveWaitlistOperation, async ({ params, currentUser }, _request, response) => {
    await leaveWaitlist(currentUser.id, params.id);
    response.status(204).end();
  });

  return routes;
}
