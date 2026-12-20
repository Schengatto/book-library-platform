import type { Connection } from "mongoose";
import {
  OUTBOX_RELAY_INTERVAL_MS,
  OUTBOX_RELAY_JOB,
  OUTBOX_RELAY_SCHEDULER,
  registerNotificationJobs,
} from "#src/jobs/notification-jobs";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { OUTBOX_FIXTURE_NOW } from "../support/outbox-fixtures";
import { RecordingMailer } from "../support/recording-mailer";
import { startReplicaSetDatabase, type TestDatabase } from "../support/replica-set-database";

describe("notification jobs", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("registers the send handler on emails and the relay handler and scheduler on scheduled", async () => {
    const queue = new InMemoryJobQueue();
    const handle = jest.spyOn(queue, "handle");
    const schedule = jest.spyOn(queue, "schedule");

    await registerNotificationJobs(queue, {
      connection,
      mailer: new RecordingMailer(),
      realClock: new FakeClock(OUTBOX_FIXTURE_NOW),
      logger: createLogger("silent"),
      appBaseUrl: "http://localhost:8080",
    });

    expect(handle.mock.calls.map(([queueName, jobName]) => `${queueName}/${jobName}`)).toEqual([
      "emails/send",
      "scheduled/relay-outbox",
    ]);
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(schedule).toHaveBeenCalledWith(
      "scheduled",
      OUTBOX_RELAY_SCHEDULER,
      OUTBOX_RELAY_INTERVAL_MS,
      OUTBOX_RELAY_JOB,
    );
    expect([OUTBOX_RELAY_SCHEDULER, OUTBOX_RELAY_JOB, OUTBOX_RELAY_INTERVAL_MS]).toEqual([
      "outbox-relay",
      "relay-outbox",
      2000,
    ]);
  });
});
