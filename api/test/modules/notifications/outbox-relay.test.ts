import type { Connection } from "mongoose";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { createRelayOutbox } from "#src/modules/notifications/outbox-relay";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { createLogCapture } from "../../support/email-delivery-harness";
import {
  createOutboxFixture,
  OUTBOX_FIXTURE_ADDRESS,
  OUTBOX_FIXTURE_NOW,
  OUTBOX_FIXTURE_RESET_URL,
  readOutboxRow,
  type OutboxFixture,
  type OutboxFixtureOptions,
} from "../../support/outbox-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";

const MINUTE_MS = 60_000;

function minutesBefore(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() - minutes * MINUTE_MS);
}

function jobIdOf(fixture: OutboxFixture): string {
  return fixture.eventKey.replaceAll(":", ".");
}

describe("outbox relay", () => {
  let database: TestDatabase;
  let connection: Connection;
  let jobQueue: InMemoryJobQueue;
  let enqueue: jest.SpyInstance;
  let capture: ReturnType<typeof createLogCapture>;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  beforeEach(async () => {
    await connection.model<OutboxRecord>(OUTBOX_MODEL).deleteMany({});
    jobQueue = new InMemoryJobQueue();
    enqueue = jest.spyOn(jobQueue, "enqueue");
    capture = createLogCapture();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function relayOutbox() {
    return createRelayOutbox({
      connection,
      jobQueue,
      realClock: new FakeClock(OUTBOX_FIXTURE_NOW),
      logger: capture.logger,
    })();
  }

  async function createRows(count: number, options: OutboxFixtureOptions): Promise<OutboxFixture[]> {
    const fixtures: OutboxFixture[] = [];
    for (let index = 0; index < count; index += 1) {
      fixtures.push(await createOutboxFixture(connection, options));
    }
    return fixtures;
  }

  async function statusesOf(fixtures: OutboxFixture[]): Promise<(string | undefined)[]> {
    const rows = await Promise.all(fixtures.map((fixture) => readOutboxRow(connection, fixture.outboxId)));
    return rows.map((row) => row?.status);
  }

  it("adds one job per pending row with the dotted jobId and marks the rows queued", async () => {
    const fixtures = await createRows(3, { status: "PENDING" });

    await relayOutbox();

    expect(enqueue.mock.calls).toEqual(
      fixtures.map((fixture) => [
        "emails",
        "send",
        { outboxId: fixture.outboxId },
        { jobId: jobIdOf(fixture) },
      ]),
    );
    const rows = await Promise.all(fixtures.map((fixture) => readOutboxRow(connection, fixture.outboxId)));
    expect(rows.map((row) => row?.status)).toEqual(["QUEUED", "QUEUED", "QUEUED"]);
    expect(rows.map((row) => row?.enqueuedAt)).toEqual(Array(3).fill(OUTBOX_FIXTURE_NOW));
  });

  it("adds nothing on a second run", async () => {
    await createRows(3, { status: "PENDING" });
    await relayOutbox();
    enqueue.mockClear();

    await relayOutbox();

    expect(enqueue).not.toHaveBeenCalled();
  });

  it("adds a queued row again only when its enqueuedAt is older than 10 minutes", async () => {
    const [stale] = await createRows(1, { status: "QUEUED", enqueuedAt: minutesBefore(OUTBOX_FIXTURE_NOW, 11) });
    const [recent] = await createRows(1, { status: "QUEUED", enqueuedAt: minutesBefore(OUTBOX_FIXTURE_NOW, 9) });

    await relayOutbox();

    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith(
      "emails",
      "send",
      { outboxId: stale?.outboxId },
      { jobId: stale === undefined ? "" : jobIdOf(stale) },
    );
    expect((await readOutboxRow(connection, stale?.outboxId ?? ""))?.enqueuedAt).toEqual(OUTBOX_FIXTURE_NOW);
    expect((await readOutboxRow(connection, recent?.outboxId ?? ""))?.enqueuedAt).toEqual(
      minutesBefore(OUTBOX_FIXTURE_NOW, 9),
    );
  });

  it("never touches a sent row", async () => {
    const [sentRow] = await createRows(1, { status: "SENT", enqueuedAt: minutesBefore(OUTBOX_FIXTURE_NOW, 30) });

    await relayOutbox();

    expect(enqueue).not.toHaveBeenCalled();
    expect(await readOutboxRow(connection, sentRow?.outboxId ?? "")).toMatchObject({
      status: "SENT",
      enqueuedAt: minutesBefore(OUTBOX_FIXTURE_NOW, 30),
    });
  });

  it("stops at the first failed add, logs once without personal data and leaves the other rows pending", async () => {
    const fixtures = await createRows(3, { status: "PENDING" });
    enqueue
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Object.assign(new Error(`down ${OUTBOX_FIXTURE_ADDRESS}`), { code: "ECONNREFUSED" }));

    await expect(relayOutbox()).resolves.toBeUndefined();

    expect(enqueue).toHaveBeenCalledTimes(2);
    expect(await statusesOf(fixtures)).toEqual(["QUEUED", "PENDING", "PENDING"]);
    expect(capture.lines).toHaveLength(1);
    const logged = JSON.parse(capture.lines[0] ?? "{}") as Record<string, unknown>;
    expect(logged).toMatchObject({
      level: 40,
      outboxId: fixtures[1]?.outboxId,
      eventKey: fixtures[1]?.eventKey,
      errorName: "Error",
      errorCode: "ECONNREFUSED",
    });
    expect(capture.lines[0]).not.toContain(OUTBOX_FIXTURE_ADDRESS);
    expect(capture.lines[0]).not.toContain(OUTBOX_FIXTURE_RESET_URL);
  });

  it("does not look at stale queued rows after a failed add", async () => {
    await createRows(1, { status: "PENDING" });
    await createRows(1, { status: "QUEUED", enqueuedAt: minutesBefore(OUTBOX_FIXTURE_NOW, 30) });
    enqueue.mockRejectedValueOnce(new Error("down"));

    await relayOutbox();

    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("relays at most 100 pending rows per run", async () => {
    const fixtures = await createRows(150, { status: "PENDING" });

    await relayOutbox();
    expect((await statusesOf(fixtures)).filter((status) => status === "QUEUED")).toHaveLength(100);

    await relayOutbox();
    expect((await statusesOf(fixtures)).filter((status) => status === "QUEUED")).toHaveLength(150);
  }, 60_000);
});
