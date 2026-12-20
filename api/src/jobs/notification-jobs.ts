import { createEmailDelivery, type EmailDeliveryDependencies } from "#src/modules/notifications/email-delivery";
import { createRelayOutbox, EMAIL_SEND_JOB } from "#src/modules/notifications/outbox-relay";
import type { JobQueue } from "#src/shared/queue/job-queue";

export const OUTBOX_RELAY_SCHEDULER = "outbox-relay";

export const OUTBOX_RELAY_JOB = "relay-outbox";

export const OUTBOX_RELAY_INTERVAL_MS = 2000;

export async function registerNotificationJobs(queue: JobQueue, dependencies: EmailDeliveryDependencies): Promise<void> {
  const relayOutbox = createRelayOutbox({
    connection: dependencies.connection,
    jobQueue: queue,
    realClock: dependencies.realClock,
    logger: dependencies.logger,
  });
  queue.handle("emails", EMAIL_SEND_JOB, createEmailDelivery(dependencies));
  queue.handle("scheduled", OUTBOX_RELAY_JOB, async () => {
    await relayOutbox();
  });
  await queue.schedule("scheduled", OUTBOX_RELAY_SCHEDULER, OUTBOX_RELAY_INTERVAL_MS, OUTBOX_RELAY_JOB);
}
