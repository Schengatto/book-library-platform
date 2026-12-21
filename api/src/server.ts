import type { Server } from "node:http";
import { createApp } from "./app";
import { loadConfig } from "#src/config/env";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { buildBusinessClock } from "#src/shared/clock/build-business-clock";
import { TIME_TRAVEL_WARNING } from "#src/shared/clock/time-travel-warning";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { listen } from "#src/shared/http/listen";
import { createLogger } from "#src/shared/logging/logger";
import { registerGracefulShutdown } from "#src/shared/process/graceful-shutdown";

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
    server.closeIdleConnections();
  });
}

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const connection = await connectMongo(config.mongoUrl);
  registerModels(connection);
  if (config.featureTimeTravel) {
    logger.warn(TIME_TRAVEL_WARNING);
  }
  const app = createApp({
    connection,
    logger,
    businessClock: buildBusinessClock(config.featureTimeTravel, systemRealClock),
    featureTimeTravel: config.featureTimeTravel,
    featureApiDocs: config.featureApiDocs,
    realClock: systemRealClock,
    appBaseUrl: config.appBaseUrl,
    paymentWebhookSecret: config.paymentWebhookSecret,
    trustProxyHops: config.trustProxyHops,
  });
  const server = await listen(app, config.port).catch(async (error: unknown) => {
    await connection.close();
    throw error;
  });
  logger.info({ port: config.port }, "Api listening");
  registerGracefulShutdown({
    logger,
    steps: [
      { name: "http server", close: () => closeServer(server) },
      { name: "mongo connection", close: () => connection.close() },
    ],
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
