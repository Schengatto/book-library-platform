import type { RealClock } from "#src/shared/clock/business-clock";
import type { ClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { createScopedBusinessClock } from "#src/shared/clock/scoped-business-clock";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { withClockOffsetPerJob } from "#src/shared/queue/clock-offset-job-queue";
import type { JobContext } from "#src/shared/queue/job-queue";

const ONE_HOUR_MS = 3_600_000;

describe("withClockOffsetPerJob", () => {
  const realClock: RealClock = { now: () => new Date("2026-12-19T10:00:00Z") };
  const businessClock = createScopedBusinessClock(realClock);

  let storedOffsetMs: number;
  let readOffsetMs: jest.Mock<Promise<number>, []>;
  let repository: ClockOffsetRepository;
  let innerQueue: InMemoryJobQueue;
  let queue: ReturnType<typeof withClockOffsetPerJob>;

  beforeEach(() => {
    storedOffsetMs = ONE_HOUR_MS;
    readOffsetMs = jest.fn(() => Promise.resolve(storedOffsetMs));
    repository = { readOffsetMs, advanceOffsetMs: jest.fn() };
    innerQueue = new InMemoryJobQueue();
    queue = withClockOffsetPerJob(innerQueue, repository);
  });

  it("runs the handler with the real time plus the stored offset", async () => {
    const seenTimes: string[] = [];
    queue.handle("scheduled", "tick", async () => {
      await Promise.resolve();
      seenTimes.push(businessClock.now().toISOString());
    });
    await queue.schedule("scheduled", "tick-scheduler", 1000, "tick");

    await innerQueue.tick("tick-scheduler");

    expect(seenTimes).toEqual(["2026-12-19T11:00:00.000Z"]);
  });

  it("reads the offset once per job run", async () => {
    queue.handle("scheduled", "tick", async () => {
      businessClock.now();
      businessClock.now();
      await Promise.resolve();
      businessClock.now();
    });
    await queue.schedule("scheduled", "tick-scheduler", 1000, "tick");

    await innerQueue.tick("tick-scheduler");
    await innerQueue.tick("tick-scheduler");

    expect(readOffsetMs).toHaveBeenCalledTimes(2);
  });

  it("sees the new offset in the next run after an advance", async () => {
    const seenTimes: string[] = [];
    queue.handle("scheduled", "tick", () => {
      seenTimes.push(businessClock.now().toISOString());
      return Promise.resolve();
    });
    await queue.schedule("scheduled", "tick-scheduler", 1000, "tick");

    await innerQueue.tick("tick-scheduler");
    storedOffsetMs = 2 * ONE_HOUR_MS;
    await innerQueue.tick("tick-scheduler");

    expect(seenTimes).toEqual(["2026-12-19T11:00:00.000Z", "2026-12-19T12:00:00.000Z"]);
  });

  it("forwards the payload and the context unchanged", async () => {
    const received: { payload: unknown; context: JobContext | undefined }[] = [];
    queue.handle("emails", "send", (payload, context) => {
      received.push({ payload, context });
      return Promise.resolve();
    });

    await queue.enqueue("emails", "send", { to: "member" });
    await innerQueue.drain();

    expect(received).toEqual([{ payload: { to: "member" }, context: { attemptsMade: 0, attempts: 8 } }]);
  });

  it("delegates enqueue, schedule, startConsuming and close to the wrapped queue", async () => {
    const enqueue = jest.spyOn(innerQueue, "enqueue");
    const schedule = jest.spyOn(innerQueue, "schedule");
    const startConsuming = jest.spyOn(innerQueue, "startConsuming");
    const close = jest.spyOn(innerQueue, "close");

    await queue.enqueue("emails", "send", { id: 1 }, { jobId: "job-1" });
    await queue.schedule("scheduled", "scheduler-1", 5000, "tick");
    await queue.startConsuming();
    await queue.close();

    expect(enqueue).toHaveBeenCalledWith("emails", "send", { id: 1 }, { jobId: "job-1" });
    expect(schedule).toHaveBeenCalledWith("scheduled", "scheduler-1", 5000, "tick");
    expect(startConsuming).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
