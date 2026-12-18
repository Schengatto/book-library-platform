import express, { type Express } from "express";
import helmet from "helmet";
import type { Connection } from "mongoose";
import { pinoHttp } from "pino-http";
import type { BusinessClock } from "./shared/clock/business-clock";
import { errorHandler } from "./shared/http/error-handler";
import { healthRoutes } from "./shared/http/health-routes";
import { notFoundHandler } from "./shared/http/not-found-handler";
import type { Logger } from "./shared/logging/logger";

export interface AppDependencies {
  connection: Connection;
  logger: Logger;
  businessClock: BusinessClock;
}

export function createApp(dependencies: AppDependencies): Express {
  const { connection, logger, businessClock } = dependencies;
  const app = express();
  app.locals.businessClock = businessClock;
  app.use(helmet());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (request) => request.url === "/api/v1/health" } }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1", healthRoutes(connection));
  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
