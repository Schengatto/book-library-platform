import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { advanceClockOperation, readClockOperation } from "./operations";
import type { DevClockService } from "./service";

export function createDevClockRouter(service: DevClockService): RouteSet {
  const routes = createRouteSet();

  routes.route(readClockOperation, async (_input, _request, response) => {
    response.json(await service.readClock());
  });

  routes.route(advanceClockOperation, async ({ body }, _request, response) => {
    response.json(await service.advanceClock(body));
  });

  return routes;
}
