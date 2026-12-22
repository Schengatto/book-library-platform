import type { JobQueue } from "./job-queue";

export const TIME_TRAVEL_SCHEDULE_INTERVAL_MS = 10_000;

export function withTimeTravelScheduleInterval(queue: JobQueue): JobQueue {
  return {
    enqueue: (queueName, jobName, payload, options) => queue.enqueue(queueName, jobName, payload, options),
    schedule: (queueName, schedulerId, everyMs, jobName) =>
      queue.schedule(queueName, schedulerId, Math.min(everyMs, TIME_TRAVEL_SCHEDULE_INTERVAL_MS), jobName),
    handle: (queueName, jobName, handler) => {
      queue.handle(queueName, jobName, handler);
    },
    startConsuming: () => queue.startConsuming(),
    close: () => queue.close(),
  };
}
