import type { Server } from "node:http";
import { createApp } from "./app";
import { loadConfig } from "./config/env";
import { createBusinessClock, systemRealClock } from "./shared/clock/business-clock";
import { connectMongo } from "./shared/db/connect-mongo";
import { listen } from "./shared/http/listen";
import { createLogger } from "./shared/logging/logger";
import { registerGracefulShutdown } from "./shared/process/graceful-shutdown";

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeIdleConnections();
  });
}

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const connection = await connectMongo(config.mongoUrl);
  const businessClock = createBusinessClock(systemRealClock, 0);
  const app = createApp({ connection, logger, businessClock });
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
