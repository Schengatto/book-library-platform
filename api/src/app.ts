import express, { type Express } from "express";
import helmet from "helmet";
import type { Connection } from "mongoose";
import { pinoHttp } from "pino-http";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { errorHandler } from "#src/shared/http/error-handler";
import { healthRoutes } from "#src/shared/http/health-routes";
import { notFoundHandler } from "#src/shared/http/not-found-handler";
import { assignRequestId } from "#src/shared/http/request-id";
import type { Logger } from "#src/shared/logging/logger";

export interface AppDependencies {
  connection: Connection;
  logger: Logger;
  businessClock: BusinessClock;
  trustProxyHops?: number;
}

export function createApp(dependencies: AppDependencies): Express {
  const { connection, logger, businessClock, trustProxyHops = 1 } = dependencies;
  const app = express();
  app.locals.businessClock = businessClock;
  app.set("trust proxy", trustProxyHops);
  app.use(helmet());
  app.use(
    pinoHttp({
      logger,
      genReqId: assignRequestId,
      autoLogging: { ignore: (request) => request.url === "/api/v1/health" },
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1", healthRoutes(connection));
  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
