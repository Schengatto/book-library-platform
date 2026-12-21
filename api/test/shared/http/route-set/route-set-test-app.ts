import express, { type RequestHandler } from "express";
import type { CurrentUser } from "#src/shared/http/current-user";
import { errorHandler } from "#src/shared/http/error-handler";
import { mountRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { createLogger } from "#src/shared/logging/logger";

const usersByRole: Record<string, CurrentUser> = {
  MEMBER: { id: "2", email: "m@library.test", role: "MEMBER", balanceCents: 0, commitments: 0 },
  LIBRARIAN: { id: "1", email: "l@library.test", role: "LIBRARIAN", balanceCents: 0, commitments: 0 },
};

const fakeAuthenticate: RequestHandler = (request, _response, next) => {
  const user = usersByRole[request.header("x-test-role") ?? ""];
  if (user) {
    request.currentUser = user;
  }
  next();
};

export function createRouteSetTestApp(routeSet: RouteSet, basePath = "/api") {
  const app = express();
  app.use(express.json());
  app.use(fakeAuthenticate);
  mountRouteSet(app, basePath, routeSet);
  app.use(errorHandler(createLogger("silent")));
  return app;
}
