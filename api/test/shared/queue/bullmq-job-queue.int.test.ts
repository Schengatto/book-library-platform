import { setTimeout } from "node:timers/promises";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { createLogger } from "#src/shared/logging/logger";
import { BullMqJobQueue } from "#src/shared/queue/bullmq-job-queue";
import { startTcpProxy } from "../../support/tcp-proxy";
import type { JobContext } from "#src/shared/queue/job-queue";

const redisUrl = process.env.REDIS_URL;
const testPrefix = `test-${String(process.pid)}-${Math.random().toString(36).slice(2, 10)}`;
const describeWithRedis = redisUrl === undefined ? describe.skip : describe;

function requireRedisUrl(): string {
  if (redisUrl === undefined) {
    throw new Error("REDIS_URL is not set");
  }
  return redisUrl;
}

async function waitUntilEnqueueFails(queue: BullMqJobQueue): Promise<void> {
  for (let poll = 0; poll < CONNECTION_LOSS_MAX_POLLS; poll += 1) {
    const outcome = await Promise.race([
      queue.enqueue("emails", "ping", {}).then(
        () => "added",
        () => "failed",
      ),
      setTimeout(CONNECTION_LOSS_POLL_MS, "pending"),
    ]);
    if (outcome === "failed") {
      return;
    }
  }
  throw new Error("The queue connection never reported the loss");
}

function waitForPayload(): { handler: (payload: unknown) => Promise<void>; received: Promise<unknown> } {
  const { promise: received, resolve: resolveReceived } = Promise.withResolvers<unknown>();
  const handler = (payload: unknown): Promise<void> => {
    resolveReceived(payload);
    return Promise.resolve();
  };
  return { handler, received };
}

const FAIL_AT_ONCE_MS = 2000;
const CONNECTION_LOSS_POLL_MS = 50;
const CONNECTION_LOSS_MAX_POLLS = 40;

describeWithRedis("BullMqJobQueue against a real Redis", () => {
  let inspectionConnection: IORedis;
  let inspectedEmails: Queue;
  let inspectedScheduled: Queue;
  let jobQueue: BullMqJobQueue;

  beforeAll(() => {
    inspectionConnection = new IORedis(requireRedisUrl(), { maxRetriesPerRequest: null });
    inspectedEmails = new Queue("emails", { prefix: testPrefix, connection: inspectionConnection });
    inspectedScheduled = new Queue("scheduled", { prefix: testPrefix, connection: inspectionConnection });
    jobQueue = new BullMqJobQueue(requireRedisUrl(), createLogger("silent"), { prefix: testPrefix });
  });

  afterAll(async () => {
    await jobQueue.close();
    await inspectedEmails.obliterate({ force: true });
    await inspectedScheduled.obliterate({ force: true });
    await inspectedEmails.close();
    await inspectedScheduled.close();
    await inspectionConnection.quit();
  });

  it("delivers the payload to the handler and ignores a duplicate jobId", async () => {
    const { handler, received } = waitForPayload();
    jobQueue.handle("emails", "ping", handler);
    await jobQueue.startConsuming();

    await jobQueue.enqueue("emails", "ping", { n: 1 }, { jobId: "ping-1" });

    await expect(received).resolves.toEqual({ n: 1 });
    await jobQueue.enqueue("emails", "ping", { n: 1 }, { jobId: "ping-1" });
    const counts = await inspectedEmails.getJobCounts("wait", "active", "delayed", "completed", "failed");
    expect(Object.values(counts).reduce((total, count) => total + count, 0)).toBe(1);
  }, 10_000);

  it("applies the delivery options of the emails queue", async () => {
    const job = await inspectedEmails.getJob("ping-1");

    expect(job?.opts).toMatchObject({
      attempts: 8,
      backoff: { type: "exponential", delay: 660000 },
      removeOnComplete: { age: 86400 },
      removeOnFail: { age: 604800 },
    });
  });

  it("applies the retry options of the scheduled queue", async () => {
    jobQueue.handle("scheduled", "noop", () => Promise.resolve());

    await jobQueue.enqueue("scheduled", "noop", {}, { jobId: "noop-1" });

    const job = await inspectedScheduled.getJob("noop-1");
    expect(job?.opts).toMatchObject({ attempts: 5, backoff: { type: "exponential", delay: 1000 } });
  });

  it("runs the job of a scheduler every interval", async () => {
    const { handler, received } = waitForPayload();
    jobQueue.handle("scheduled", "beat", handler);

    await jobQueue.schedule("scheduled", "beat-scheduler", 200, "beat");

    await expect(received).resolves.toBeDefined();
  }, 10_000);

  it("keeps every key of both queues under the given prefix", async () => {
    const keys = await inspectionConnection.keys(`${testPrefix}:*`);

    expect(keys.some((key) => key.startsWith(`${testPrefix}:emails:`))).toBe(true);
    expect(keys.some((key) => key.startsWith(`${testPrefix}:scheduled:`))).toBe(true);
  });

  it("gives the handler the attempt context", async () => {
    const { promise: received, resolve } = Promise.withResolvers<JobContext | undefined>();
    jobQueue.handle("emails", "with-context", (_payload, context) => {
      resolve(context);
      return Promise.resolve();
    });

    await jobQueue.enqueue("emails", "with-context", {}, { jobId: "with-context-1" });

    await expect(received).resolves.toEqual({ attemptsMade: 0, attempts: 8 });
  });

  it("fails at once when Redis becomes unreachable", async () => {
    const { hostname, port } = new URL(requireRedisUrl());
    const proxy = await startTcpProxy({ host: hostname, port: Number(port) });
    const proxiedQueue = new BullMqJobQueue(`redis://127.0.0.1:${String(proxy.port)}`, createLogger("silent"), {
      prefix: testPrefix,
    });
    try {
      await proxiedQueue.enqueue("emails", "ping", {}, { jobId: "online-1" });
      await proxy.sever();
      await waitUntilEnqueueFails(proxiedQueue);
      const startedAt = performance.now();

      await expect(proxiedQueue.enqueue("emails", "ping", {}, { jobId: "offline-1" })).rejects.toThrow(
        "enableOfflineQueue options is false",
      );

      expect(performance.now() - startedAt).toBeLessThan(FAIL_AT_ONCE_MS);
    } finally {
      await proxiedQueue.close();
    }
  });

  it("rejects a jobId containing a colon", async () => {
    await expect(jobQueue.enqueue("emails", "ping", {}, { jobId: "hold:1" })).rejects.toThrow(
      'Invalid jobId "hold:1": it must not contain ":"',
    );
  });
});
