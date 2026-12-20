import type { Connection } from "mongoose";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { createRelayOutbox } from "#src/modules/notifications/outbox-relay";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";
import { createOutboxFixture, OUTBOX_FIXTURE_NOW, readOutboxRow } from "../../support/outbox-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";

const STALE_ENQUEUED_AT = new Date(OUTBOX_FIXTURE_NOW.getTime() - 11 * 60_000);
const CONCURRENT_ENQUEUED_AT = new Date(OUTBOX_FIXTURE_NOW.getTime() - 20_000);

describe("outbox relay races", () => {
  let database: TestDatabase;
  let connection: Connection;
  let jobQueue: InMemoryJobQueue;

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
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function changeRowDuringAdd(outboxId: string, changes: Partial<OutboxRecord>): void {
    jest.spyOn(jobQueue, "enqueue").mockImplementationOnce(async () => {
      await connection.model<OutboxRecord>(OUTBOX_MODEL).updateOne({ _id: outboxId }, { $set: changes });
    });
  }

  function relayOutbox() {
    return createRelayOutbox({
      connection,
      jobQueue,
      realClock: new FakeClock(OUTBOX_FIXTURE_NOW),
      logger: createLogger("silent"),
    })();
  }

  it("does not move a row to queued when the delivery already sent it during the add", async () => {
    const { outboxId } = await createOutboxFixture(connection, { status: "PENDING" });
    changeRowDuringAdd(outboxId, { status: "SENT", sentAt: OUTBOX_FIXTURE_NOW });

    await relayOutbox();

    expect(await readOutboxRow(connection, outboxId)).toMatchObject({ status: "SENT", enqueuedAt: null });
  });

  it("does not overwrite a sent row when the re-add finishes after the delivery", async () => {
    const { outboxId } = await createOutboxFixture(connection, { status: "QUEUED", enqueuedAt: STALE_ENQUEUED_AT });
    changeRowDuringAdd(outboxId, { status: "SENT", sentAt: OUTBOX_FIXTURE_NOW });

    await relayOutbox();

    expect(await readOutboxRow(connection, outboxId)).toMatchObject({
      status: "SENT",
      enqueuedAt: STALE_ENQUEUED_AT,
    });
  });

  it("does not overwrite an enqueuedAt that another relay moved during the re-add", async () => {
    const { outboxId } = await createOutboxFixture(connection, { status: "QUEUED", enqueuedAt: STALE_ENQUEUED_AT });
    changeRowDuringAdd(outboxId, { enqueuedAt: CONCURRENT_ENQUEUED_AT });

    await relayOutbox();

    expect((await readOutboxRow(connection, outboxId))?.enqueuedAt).toEqual(CONCURRENT_ENQUEUED_AT);
  });
});
