import type { JobQueue } from "#src/shared/queue/job-queue";
import {
  TIME_TRAVEL_SCHEDULE_INTERVAL_MS,
  withTimeTravelScheduleInterval,
} from "#src/shared/queue/time-travel-schedule-job-queue";

function createRecordingQueue() {
  const calls = {
    enqueue: jest.fn().mockResolvedValue(undefined),
    schedule: jest.fn().mockResolvedValue(undefined),
    handle: jest.fn(),
    startConsuming: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(undefined),
  };
  const innerQueue: JobQueue = { ...calls };
  return { calls, queue: withTimeTravelScheduleInterval(innerQueue) };
}

describe("withTimeTravelScheduleInterval", () => {
  it("shortens a slower scheduler to the time travel interval", async () => {
    const { calls, queue } = createRecordingQueue();

    await queue.schedule("scheduled", "late-fees", 300_000, "reconcile-late-fees");

    expect(calls.schedule).toHaveBeenCalledWith("scheduled", "late-fees", TIME_TRAVEL_SCHEDULE_INTERVAL_MS, "reconcile-late-fees");
  });

  it("keeps a faster scheduler at its own interval", async () => {
    const { calls, queue } = createRecordingQueue();

    await queue.schedule("scheduled", "outbox-relay", 2000, "relay-outbox");

    expect(calls.schedule).toHaveBeenCalledWith("scheduled", "outbox-relay", 2000, "relay-outbox");
  });

  it("passes enqueue, handle, consuming and close through unchanged", async () => {
    const { calls, queue } = createRecordingQueue();
    const handler = jest.fn().mockResolvedValue(undefined);

    await queue.enqueue("emails", "send-email", { id: 1 }, { jobId: "email-1" });
    queue.handle("scheduled", "tick", handler);
    await queue.startConsuming();
    await queue.close();

    expect(calls.enqueue).toHaveBeenCalledWith("emails", "send-email", { id: 1 }, { jobId: "email-1" });
    expect(calls.handle).toHaveBeenCalledWith("scheduled", "tick", handler);
    expect(calls.startConsuming).toHaveBeenCalledTimes(1);
    expect(calls.close).toHaveBeenCalledTimes(1);
  });
});
