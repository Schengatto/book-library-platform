export type QueueName = "emails" | "scheduled";

export interface JobContext {
  attemptsMade: number;
  attempts: number;
}

export type JobHandler = (payload: unknown, context?: JobContext) => Promise<void>;

export interface EnqueueOptions {
  jobId?: string;
  attempts?: number;
}

export interface JobQueue {
  enqueue(queue: QueueName, jobName: string, payload: unknown, options?: EnqueueOptions): Promise<void>;
  schedule(queue: QueueName, schedulerId: string, everyMs: number, jobName: string): Promise<void>;
  handle(queue: QueueName, jobName: string, handler: JobHandler): void;
  startConsuming(): Promise<void>;
  close(): Promise<void>;
}

export const queueNames: readonly QueueName[] = ["emails", "scheduled"];

export const jobAttemptsByQueue: Record<QueueName, number> = { emails: 8, scheduled: 5 };

export function isFinalAttempt(context: JobContext): boolean {
  return context.attemptsMade + 1 >= context.attempts;
}

export function assertValidJobId(jobId: string | undefined): void {
  if (jobId?.includes(":")) {
    throw new Error(`Invalid jobId "${jobId}": it must not contain ":"`);
  }
}
