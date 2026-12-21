import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import type { JobHandler } from "#src/shared/queue/job-queue";

function collectPayloadsInto(received: unknown[]): JobHandler {
  return (payload) => {
    received.push(payload);
    return Promise.resolve();
  };
}

describe("InMemoryJobQueue", () => {
  let queue: InMemoryJobQueue;

  beforeEach(() => {
    queue = new InMemoryJobQueue();
  });

  it("runs a job enqueued twice with the same jobId only once", async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    queue.handle("emails", "send", handler);

    await queue.enqueue("emails", "send", { n: 1 }, { jobId: "a" });
    await queue.enqueue("emails", "send", { n: 2 }, { jobId: "a" });

    expect(await queue.drain()).toBe(1);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ n: 1 }, expect.anything());
  });

  it("ignores a re-enqueue of a jobId that already completed", async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    queue.handle("emails", "send", handler);
    await queue.enqueue("emails", "send", { n: 1 }, { jobId: "a" });
    await queue.drain();

    await queue.enqueue("emails", "send", { n: 1 }, { jobId: "a" });

    expect(await queue.drain()).toBe(0);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("keeps the same jobId distinct across queues", async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    queue.handle("emails", "send", handler);
    queue.handle("scheduled", "send", handler);

    await queue.enqueue("emails", "send", {}, { jobId: "a" });
    await queue.enqueue("scheduled", "send", {}, { jobId: "a" });

    expect(await queue.drain()).toBe(2);
  });

  it("runs jobs without a jobId in enqueue order", async () => {
    const received: unknown[] = [];
    queue.handle("emails", "send", collectPayloadsInto(received));

    await queue.enqueue("emails", "send", "first");
    await queue.enqueue("emails", "send", "second");

    expect(await queue.drain()).toBe(2);
    expect(received).toEqual(["first", "second"]);
  });

  it("runs the jobs that a handler enqueues during the drain", async () => {
    const received: unknown[] = [];
    queue.handle("emails", "outer", async () => queue.enqueue("emails", "inner", "x"));
    queue.handle("emails", "inner", collectPayloadsInto(received));

    await queue.enqueue("emails", "outer", undefined);

    expect(await queue.drain()).toBe(2);
    expect(received).toEqual(["x"]);
  });

  it("rejects the drain with the first handler error", async () => {
    queue.handle("emails", "send", () => Promise.reject(new Error("smtp down")));
    await queue.enqueue("emails", "send", {});

    await expect(queue.drain()).rejects.toThrow("smtp down");
  });

  it("rejects the drain when a job has no handler, naming the job", async () => {
    await queue.enqueue("emails", "unhandled-job", {});

    await expect(queue.drain()).rejects.toThrow("unhandled-job");
  });

  it("runs the job of a scheduler on tick with an undefined payload", async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    queue.handle("scheduled", "expire-holds", handler);
    await queue.schedule("scheduled", "hold-expiry", 30000, "expire-holds");

    await queue.tick("hold-expiry");

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(undefined, expect.anything());
  });

  it("gives the handler the attempt context of the queue", async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    queue.handle("emails", "send", handler);
    queue.handle("scheduled", "beat", handler);
    await queue.enqueue("emails", "send", {});
    await queue.enqueue("scheduled", "beat", {});

    await queue.drain();

    expect(handler).toHaveBeenNthCalledWith(1, {}, { attemptsMade: 0, attempts: 8 });
    expect(handler).toHaveBeenNthCalledWith(2, {}, { attemptsMade: 0, attempts: 5 });
  });

  it("gives the handler the attempts of the job when the enqueue sets them", async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    queue.handle("scheduled", "once", handler);
    await queue.enqueue("scheduled", "once", {}, { attempts: 1 });

    await queue.drain();

    expect(handler).toHaveBeenCalledWith({}, { attemptsMade: 0, attempts: 1 });
  });

  it("rejects a tick of an unknown scheduler", async () => {
    await expect(queue.tick("missing")).rejects.toThrow("missing");
  });

  it("rejects a jobId containing a colon, like the BullMQ adapter", async () => {
    await expect(queue.enqueue("emails", "send", {}, { jobId: "hold:1" })).rejects.toThrow(
      'Invalid jobId "hold:1": it must not contain ":"',
    );
  });
});
