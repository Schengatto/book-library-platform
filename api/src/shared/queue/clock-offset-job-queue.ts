import type { ClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { withClockOffsetPerCall } from "#src/shared/clock/with-clock-offset-per-call";
import type { JobQueue } from "./job-queue";

export function withClockOffsetPerJob(queue: JobQueue, repository: ClockOffsetRepository): JobQueue {
  return {
    enqueue: (queueName, jobName, payload, options) => queue.enqueue(queueName, jobName, payload, options),
    schedule: (queueName, schedulerId, everyMs, jobName) => queue.schedule(queueName, schedulerId, everyMs, jobName),
    handle: (queueName, jobName, handler) => {
      queue.handle(queueName, jobName, withClockOffsetPerCall(handler, repository));
    },
    startConsuming: () => queue.startConsuming(),
    close: () => queue.close(),
  };
}
