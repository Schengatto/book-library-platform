import {
  createQueueDueSoonReminders,
  createQueueOverdueReminders,
  type QueueRemindersDependencies,
} from "#src/modules/circulation/application/queue-reminders";
import type { JobQueue } from "#src/shared/queue/job-queue";

export const DUE_SOON_SCHEDULER = "due-soon-reminders";
export const OVERDUE_SCHEDULER = "overdue-reminders";

export const QUEUE_DUE_SOON_JOB = "queue-due-soon-reminders";
export const QUEUE_OVERDUE_JOB = "queue-overdue-reminders";

export const REMINDER_JOBS_INTERVAL_MS = 300_000;

export async function registerReminderJobs(queue: JobQueue, dependencies: QueueRemindersDependencies): Promise<void> {
  const queueDueSoonReminders = createQueueDueSoonReminders(dependencies);
  const queueOverdueReminders = createQueueOverdueReminders(dependencies);
  queue.handle("scheduled", QUEUE_DUE_SOON_JOB, async () => {
    await queueDueSoonReminders();
  });
  queue.handle("scheduled", QUEUE_OVERDUE_JOB, async () => {
    await queueOverdueReminders();
  });
  await queue.schedule("scheduled", DUE_SOON_SCHEDULER, REMINDER_JOBS_INTERVAL_MS, QUEUE_DUE_SOON_JOB);
  await queue.schedule("scheduled", OVERDUE_SCHEDULER, REMINDER_JOBS_INTERVAL_MS, QUEUE_OVERDUE_JOB);
}
