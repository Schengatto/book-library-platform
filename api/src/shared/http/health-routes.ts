import { ConnectionStates, type Connection } from "mongoose";
import { healthOperation } from "./health-operations";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";

async function isMongoReachable(connection: Connection): Promise<boolean> {
  if (connection.readyState !== ConnectionStates.connected || !connection.db) {
    return false;
  }
  try {
    await connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}

export function healthRoutes(connection: Connection): RouteSet {
  const routes = createRouteSet();
  routes.route(healthOperation, async (_input, _request, response) => {
    const reachable = await isMongoReachable(connection);
    response.status(reachable ? 200 : 503).json({ status: reachable ? "ok" : "unavailable" });
  });
  return routes;
}
