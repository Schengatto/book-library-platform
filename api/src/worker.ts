import { loadConfig } from "#src/config/env";
import { registerCatalogueImport } from "#src/jobs/catalogue-import";
import { registerHoldExpiry } from "#src/jobs/hold-expiry";
import { registerNotificationJobs } from "#src/jobs/notification-jobs";
import { registerReminderJobs } from "#src/jobs/reminder-jobs";
import { registerWalletJobs } from "#src/jobs/wallet-jobs";
import { createSmtpMailer } from "#src/modules/notifications/smtp-mailer";
import { registerWaitlistSweep } from "#src/jobs/waitlist-sweep";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { buildBusinessClock } from "#src/shared/clock/build-business-clock";
import { createClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { TIME_TRAVEL_WARNING } from "#src/shared/clock/time-travel-warning";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { createLogger } from "#src/shared/logging/logger";
import { registerGracefulShutdown } from "#src/shared/process/graceful-shutdown";
import { BullMqJobQueue } from "#src/shared/queue/bullmq-job-queue";
import { withClockOffsetPerJob } from "#src/shared/queue/clock-offset-job-queue";
import { withTimeTravelScheduleInterval } from "#src/shared/queue/time-travel-schedule-job-queue";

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
  if (config.featureTimeTravel) {
    logger.warn(TIME_TRAVEL_WARNING);
  }
  const bullQueue = new BullMqJobQueue(config.redisUrl, logger);
  const queue = config.featureTimeTravel
    ? withTimeTravelScheduleInterval(withClockOffsetPerJob(bullQueue, createClockOffsetRepository(connection)))
    : bullQueue;
  const businessClock = buildBusinessClock(config.featureTimeTravel, systemRealClock);
  const mailer = createSmtpMailer({
    host: config.smtpHost,
    port: config.smtpPort,
    requireTls: config.smtpRequireTls,
  });
  await registerHoldExpiry(queue, { connection, businessClock, logger });
  await registerWaitlistSweep(queue, { connection, businessClock, logger });
  await registerWalletJobs(queue, { connection, businessClock, logger });
  await registerReminderJobs(queue, { connection, businessClock });
  registerCatalogueImport(queue, { connection, businessClock, realClock: systemRealClock, logger });
  await registerNotificationJobs(queue, {
    connection,
    mailer,
    realClock: systemRealClock,
    logger,
    appBaseUrl: config.appBaseUrl,
  });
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
