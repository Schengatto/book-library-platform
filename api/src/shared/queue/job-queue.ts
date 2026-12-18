export type QueueName = "emails" | "scheduled";

export type JobHandler = (payload: unknown) => Promise<void>;

export interface EnqueueOptions {
  jobId?: string;
}

export interface JobQueue {
  enqueue(queue: QueueName, jobName: string, payload: unknown, options?: EnqueueOptions): Promise<void>;
  schedule(queue: QueueName, schedulerId: string, everyMs: number, jobName: string): Promise<void>;
  handle(queue: QueueName, jobName: string, handler: JobHandler): void;
  startConsuming(): Promise<void>;
  close(): Promise<void>;
}

export const queueNames: readonly QueueName[] = ["emails", "scheduled"];

export function assertValidJobId(jobId: string | undefined): void {
  if (jobId?.includes(":")) {
    throw new Error(`Invalid jobId "${jobId}": it must not contain ":"`);
  }
}
