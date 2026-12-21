import { Queue, Worker, type Job, type JobsOptions } from "bullmq";
import IORedis from "ioredis";
import type { Logger } from "#src/shared/logging/logger";
import { buildJobFailureLogFields } from "./job-failure-log";
import {
  assertValidJobId,
  jobAttemptsByQueue,
  queueNames,
  type EnqueueOptions,
  type JobHandler,
  type JobQueue,
  type QueueName,
} from "./job-queue";

const concurrencyByQueue: Record<QueueName, number> = { emails: 1, scheduled: 4 };

const defaultJobOptionsByQueue: Record<QueueName, JobsOptions> = {
  emails: {
    attempts: jobAttemptsByQueue.emails,
    backoff: { type: "exponential", delay: 660000 },
    removeOnComplete: { age: 86400 },
    removeOnFail: { age: 604800 },
  },
  scheduled: {
    attempts: jobAttemptsByQueue.scheduled,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: { age: 86400 },
    removeOnFail: { age: 604800 },
  },
};

export interface BullMqJobQueueOptions {
  prefix?: string;
}

export class BullMqJobQueue implements JobQueue {
  private readonly connection: IORedis;
  private readonly queueConnection: IORedis;
  private readonly queues: Record<QueueName, Queue>;
  private readonly handlers = new Map<string, JobHandler>();
  private readonly workers: Worker[] = [];

  constructor(
    redisUrl: string,
    private readonly logger: Logger,
    private readonly options: BullMqJobQueueOptions = {},
  ) {
    this.connection = this.createConnection(redisUrl, { maxRetriesPerRequest: null });
    this.queueConnection = this.createConnection(redisUrl, { enableOfflineQueue: false, maxRetriesPerRequest: 1 });
    this.queues = {
      emails: this.createQueue("emails"),
      scheduled: this.createQueue("scheduled"),
    };
  }

  async enqueue(queue: QueueName, jobName: string, payload: unknown, options: EnqueueOptions = {}): Promise<void> {
    assertValidJobId(options.jobId);
    await this.queues[queue].add(jobName, payload, {
      ...(options.jobId === undefined ? {} : { jobId: options.jobId }),
      ...(options.attempts === undefined ? {} : { attempts: options.attempts }),
    });
  }

  async schedule(queue: QueueName, schedulerId: string, everyMs: number, jobName: string): Promise<void> {
    await this.queues[queue].upsertJobScheduler(schedulerId, { every: everyMs }, { name: jobName });
  }

  handle(queue: QueueName, jobName: string, handler: JobHandler): void {
    this.handlers.set(`${queue}/${jobName}`, handler);
  }

  async startConsuming(): Promise<void> {
    await Promise.all(queueNames.map((queue) => this.queues[queue].waitUntilReady()));
    for (const queue of queueNames) {
      this.workers.push(this.createWorker(queue));
    }
    await Promise.all(this.workers.map((worker) => worker.waitUntilReady()));
  }

  async close(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.close()));
    await Promise.all(queueNames.map((queue) => this.queues[queue].close()));
    this.workers.length = 0;
    await Promise.all([this.connection, this.queueConnection].map((connection) => this.quitConnection(connection)));
  }

  private createConnection(redisUrl: string, options: { maxRetriesPerRequest: number | null; enableOfflineQueue?: false }): IORedis {
    const connection = new IORedis(redisUrl, options);
    connection.on("error", (error) => {
      this.logger.error({ err: error }, "Redis connection error");
    });
    return connection;
  }

  private async quitConnection(connection: IORedis): Promise<void> {
    if (connection.status === "ready") {
      await connection.quit();
      return;
    }
    connection.disconnect();
  }

  private createQueue(name: QueueName): Queue {
    const queue = new Queue(name, {
      ...this.prefixOption(),
      connection: this.queueConnection,
      defaultJobOptions: defaultJobOptionsByQueue[name],
    });
    queue.on("error", (error) => {
      this.logger.error({ err: error, queue: name }, "Queue error");
    });
    return queue;
  }

  private createWorker(name: QueueName): Worker {
    const worker = new Worker(name, (job) => this.process(name, job), {
      ...this.prefixOption(),
      connection: this.connection,
      concurrency: concurrencyByQueue[name],
    });
    worker.on("error", (error) => {
      this.logger.error({ err: error, queue: name }, "Worker error");
    });
    worker.on("failed", (job, error) => {
      this.logger.warn(buildJobFailureLogFields(name, job, error), "Job failed");
    });
    return worker;
  }

  private prefixOption(): { prefix?: string } {
    return this.options.prefix === undefined ? {} : { prefix: this.options.prefix };
  }

  private async process(queue: QueueName, job: Job): Promise<void> {
    const handler = this.handlers.get(`${queue}/${job.name}`);
    if (handler === undefined) {
      throw new Error(`No handler registered for job "${job.name}" on queue "${queue}"`);
    }
    this.logger.info({ queue, jobId: job.id, jobName: job.name }, "Job started");
    await handler(job.data, {
      attemptsMade: job.attemptsMade,
      attempts: job.opts.attempts ?? jobAttemptsByQueue[queue],
    });
  }
}
