import {
  assertValidJobId,
  jobAttemptsByQueue,
  type EnqueueOptions,
  type JobHandler,
  type JobQueue,
  type QueueName,
} from "./job-queue";

interface PendingJob {
  queue: QueueName;
  jobName: string;
  payload: unknown;
  attempts?: number;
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

  enqueue(queue: QueueName, jobName: string, payload: unknown, options: EnqueueOptions = {}): Promise<void> {
    return Promise.try(() => {
      const attempts = options.attempts === undefined ? {} : { attempts: options.attempts };
      this.addPendingJob({ queue, jobName, payload, ...attempts }, options.jobId);
    });
  }

  schedule(queue: QueueName, schedulerId: string, _everyMs: number, jobName: string): Promise<void> {
    this.schedulers.set(schedulerId, { queue, jobName });
    return Promise.resolve();
  }

  handle(queue: QueueName, jobName: string, handler: JobHandler): void {
    this.handlers.set(handlerKey(queue, jobName), handler);
  }

  startConsuming(): Promise<void> {
    return Promise.resolve();
  }

  close(): Promise<void> {
    return Promise.resolve();
  }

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

  private addPendingJob(job: PendingJob, jobId: string | undefined): void {
    assertValidJobId(jobId);
    if (jobId !== undefined && !this.rememberJobId(`${job.queue}/${jobId}`)) {
      return;
    }
    this.pendingJobs.push(job);
  }

  private rememberJobId(dedupKey: string): boolean {
    if (this.knownJobIds.has(dedupKey)) {
      return false;
    }
    this.knownJobIds.add(dedupKey);
    return true;
  }

  private async run(job: PendingJob): Promise<void> {
    const handler = this.handlers.get(handlerKey(job.queue, job.jobName));
    if (handler === undefined) {
      throw new Error(`No handler registered for job "${job.jobName}" on queue "${job.queue}"`);
    }
    await handler(job.payload, { attemptsMade: 0, attempts: job.attempts ?? jobAttemptsByQueue[job.queue] });
  }
}
