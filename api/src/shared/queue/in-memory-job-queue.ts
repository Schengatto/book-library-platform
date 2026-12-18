import { assertValidJobId, type EnqueueOptions, type JobHandler, type JobQueue, type QueueName } from "./job-queue";

interface PendingJob {
  queue: QueueName;
  jobName: string;
  payload: unknown;
}

interface Scheduler {
  queue: QueueName;
  jobName: string;
}

function handlerKey(queue: QueueName, jobName: string): string {
  return `${queue}/${jobName}`;
}

export class InMemoryJobQueue implements JobQueue {
  private readonly pendingJobs: PendingJob[] = [];
  private readonly knownJobIds = new Set<string>();
  private readonly handlers = new Map<string, JobHandler>();
  private readonly schedulers = new Map<string, Scheduler>();

  async enqueue(queue: QueueName, jobName: string, payload: unknown, options: EnqueueOptions = {}): Promise<void> {
    assertValidJobId(options.jobId);
    if (options.jobId !== undefined) {
      const dedupKey = `${queue}/${options.jobId}`;
      if (this.knownJobIds.has(dedupKey)) {
        return;
      }
      this.knownJobIds.add(dedupKey);
    }
    this.pendingJobs.push({ queue, jobName, payload });
  }

  async schedule(queue: QueueName, schedulerId: string, _everyMs: number, jobName: string): Promise<void> {
    this.schedulers.set(schedulerId, { queue, jobName });
  }

  handle(queue: QueueName, jobName: string, handler: JobHandler): void {
    this.handlers.set(handlerKey(queue, jobName), handler);
  }

  async startConsuming(): Promise<void> {}

  async close(): Promise<void> {}

  async drain(): Promise<number> {
    let jobsRun = 0;
    for (let job = this.pendingJobs.shift(); job !== undefined; job = this.pendingJobs.shift()) {
      await this.run(job);
      jobsRun += 1;
    }
    return jobsRun;
  }

  async tick(schedulerId: string): Promise<void> {
    const scheduler = this.schedulers.get(schedulerId);
    if (scheduler === undefined) {
      throw new Error(`Unknown scheduler "${schedulerId}"`);
    }
    await this.run({ ...scheduler, payload: undefined });
  }

  private async run(job: PendingJob): Promise<void> {
    const handler = this.handlers.get(handlerKey(job.queue, job.jobName));
    if (handler === undefined) {
      throw new Error(`No handler registered for job "${job.jobName}" on queue "${job.queue}"`);
    }
    await handler(job.payload);
  }
}
