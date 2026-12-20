import { setTimeout } from "node:timers/promises";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { Connection } from "mongoose";
import { registerNotificationJobs } from "#src/jobs/notification-jobs";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { BullMqJobQueue } from "#src/shared/queue/bullmq-job-queue";
import { RecordingMailer } from "../../support/recording-mailer";
import {
  createOutboxFixture,
  OUTBOX_FIXTURE_APP_BASE_URL,
  OUTBOX_FIXTURE_NOW,
  readOutboxRow,
  type OutboxFixture,
} from "../../support/outbox-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";

const redisUrl = process.env.REDIS_URL;
const testPrefix = `test-${String(process.pid)}-${Math.random().toString(36).slice(2, 10)}`;
const describeWithRedis = redisUrl === undefined ? describe.skip : describe;

const ROW_COUNT = 5;
const POLL_MS = 200;
const MAX_POLLS = 100;

function requireRedisUrl(): string {
  if (redisUrl === undefined) {
    throw new Error("REDIS_URL is not set");
  }
  return redisUrl;
}

describeWithRedis("email pipeline against a real Redis", () => {
  let database: TestDatabase;
  let connection: Connection;
  let inspectionConnection: IORedis;
  let inspectedQueues: Queue[];
  let firstInstance: BullMqJobQueue;
  let secondInstance: BullMqJobQueue;
  const mailer = new RecordingMailer();

  async function startInstance(): Promise<BullMqJobQueue> {
    const instance = new BullMqJobQueue(requireRedisUrl(), createLogger("silent"), { prefix: testPrefix });
    await registerNotificationJobs(instance, {
      connection,
      mailer,
      realClock: new FakeClock(OUTBOX_FIXTURE_NOW),
      logger: createLogger("silent"),
      appBaseUrl: OUTBOX_FIXTURE_APP_BASE_URL,
    });
    await instance.startConsuming();
    return instance;
  }

  async function waitUntilAllSent(fixtures: OutboxFixture[]): Promise<void> {
    for (let poll = 0; poll < MAX_POLLS; poll += 1) {
      const rows = await Promise.all(fixtures.map((fixture) => readOutboxRow(connection, fixture.outboxId)));
      if (rows.every((row) => row?.status === "SENT")) return;
      await setTimeout(POLL_MS);
    }
    throw new Error("The outbox rows were not all sent in time");
  }

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    inspectionConnection = new IORedis(requireRedisUrl(), { maxRetriesPerRequest: null });
    inspectedQueues = ["emails", "scheduled"].map(
      (name) => new Queue(name, { prefix: testPrefix, connection: inspectionConnection }),
    );
    firstInstance = await startInstance();
    secondInstance = await startInstance();
  }, 120_000);

  afterAll(async () => {
    await firstInstance.close();
    await secondInstance.close();
    for (const inspectedQueue of inspectedQueues) {
      await inspectedQueue.obliterate({ force: true });
      await inspectedQueue.close();
    }
    await inspectionConnection.quit();
    await database.stop();
  });

  it("sends every pending row through the relay and the registered handlers", async () => {
    const fixtures: OutboxFixture[] = [];
    for (let index = 0; index < ROW_COUNT; index += 1) {
      fixtures.push(await createOutboxFixture(connection, { status: "PENDING" }));
    }

    await waitUntilAllSent(fixtures);

    expect(mailer.sent).toHaveLength(ROW_COUNT);
  }, 60_000);
});
