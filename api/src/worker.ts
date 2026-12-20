import { loadConfig } from "#src/config/env";
import { registerHoldExpiry } from "#src/jobs/hold-expiry";
import { registerWalletJobs } from "#src/jobs/wallet-jobs";
import { registerWaitlistSweep } from "#src/jobs/waitlist-sweep";
import { createBusinessClock, systemRealClock } from "#src/shared/clock/business-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { createLogger } from "#src/shared/logging/logger";
import { registerGracefulShutdown } from "#src/shared/process/graceful-shutdown";
import { BullMqJobQueue } from "#src/shared/queue/bullmq-job-queue";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  if (config.redisUrl === undefined) {
    throw new Error("Invalid configuration: REDIS_URL is required by the worker");
  }
  if (config.smtpHost === undefined || config.smtpPort === undefined) {
    throw new Error("Invalid configuration: SMTP_HOST and SMTP_PORT are required by the worker");
  }
  const connection = await connectMongo(config.mongoUrl);
  registerModels(connection);
  const queue = new BullMqJobQueue(config.redisUrl, logger);
  const businessClock = createBusinessClock(systemRealClock, 0);
  await registerHoldExpiry(queue, { connection, businessClock, logger });
  await registerWaitlistSweep(queue, { connection, businessClock, logger });
  await registerWalletJobs(queue, { connection, businessClock, logger });
  await queue.startConsuming();
  logger.info("worker started");
  registerGracefulShutdown({
    logger,
    steps: [
      { name: "job queue", close: () => queue.close() },
      { name: "mongo connection", close: () => connection.close() },
    ],
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
