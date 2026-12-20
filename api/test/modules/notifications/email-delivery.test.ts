import { Types, type Connection } from "mongoose";
import { createEmailDelivery } from "#src/modules/notifications/email-delivery";
import { OUTBOX_MODEL } from "#src/modules/notifications/outbox-model";
import { OutboxRowBusyError } from "#src/modules/notifications/send-error";
import { FakeClock } from "#src/shared/clock/fake-clock";
import type { JobHandler } from "#src/shared/queue/job-queue";
import { createLogCapture } from "../../support/email-delivery-harness";
import { RecordingMailer } from "../../support/recording-mailer";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";
import {
  createOutboxFixture,
  OUTBOX_FIXTURE_ADDRESS,
  OUTBOX_FIXTURE_APP_BASE_URL,
  OUTBOX_FIXTURE_NOW,
  OUTBOX_FIXTURE_RESET_URL,
  readOutboxRow,
} from "../../support/outbox-fixtures";

describe("email delivery", () => {
  let database: TestDatabase;
  let connection: Connection;
  let mailer: RecordingMailer;
  let logLines: string[];
  let logger: ReturnType<typeof createLogCapture>["logger"];

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  beforeEach(() => {
    mailer = new RecordingMailer();
    ({ lines: logLines, logger } = createLogCapture());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function buildHandler(clock = new FakeClock(OUTBOX_FIXTURE_NOW)): JobHandler {
    return createEmailDelivery({
      connection,
      mailer,
      realClock: clock,
      logger,
      appBaseUrl: OUTBOX_FIXTURE_APP_BASE_URL,
    });
  }

  const firstOfEight = { attemptsMade: 0, attempts: 8 };

  it.each(["QUEUED", "PENDING"] as const)("sends a %s row once and marks it SENT", async (status) => {
    const { outboxId, eventKey } = await createOutboxFixture(connection, { status });

    await buildHandler()({ outboxId }, firstOfEight);

    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({
      to: OUTBOX_FIXTURE_ADDRESS,
      messageId: `<${eventKey.replaceAll(":", ".")}@library.local>`,
    });
    expect(mailer.sent[0]?.text).toContain(OUTBOX_FIXTURE_RESET_URL);
    const row = await readOutboxRow(connection, outboxId);
    expect(row).toMatchObject({ status: "SENT", sentAt: OUTBOX_FIXTURE_NOW, claimedUntil: null });
    expect(row?.data).not.toHaveProperty("resetUrl");
  });

  it.each(["SENT", "DROPPED", "FAILED"] as const)("sends nothing for a row already %s", async (status) => {
    const { outboxId } = await createOutboxFixture(connection, { status });

    await buildHandler()({ outboxId }, firstOfEight);

    expect(mailer.sent).toHaveLength(0);
    expect((await readOutboxRow(connection, outboxId))?.status).toBe(status);
  });

  it.each(["deleted", "missing"] as const)("drops the row of a %s recipient without sending", async (recipient) => {
    const { outboxId } = await createOutboxFixture(connection, { recipient });

    await buildHandler()({ outboxId }, firstOfEight);

    expect(mailer.sent).toHaveLength(0);
    const row = await readOutboxRow(connection, outboxId);
    expect(row).toMatchObject({ status: "DROPPED", claimedUntil: null });
    expect(row?.data).not.toHaveProperty("resetUrl");
  });

  it("treats a recipient without a deletedAt field as not deleted", async () => {
    const { outboxId, userId } = await createOutboxFixture(connection);
    await connection
      .collection("users")
      .updateOne({ _id: new Types.ObjectId(userId) }, { $unset: { deletedAt: "" } });

    await buildHandler()({ outboxId }, firstOfEight);

    expect(mailer.sent).toHaveLength(1);
  });

  it("returns without sending when the row does not exist", async () => {
    await buildHandler()({ outboxId: "0123456789abcdef01234567" }, firstOfEight);

    expect(mailer.sent).toHaveLength(0);
  });

  it("throws OutboxRowBusyError while another worker holds the claim and takes the row once the lease expires", async () => {
    const claimedUntil = new Date(OUTBOX_FIXTURE_NOW.getTime() + 30_000);
    const { outboxId } = await createOutboxFixture(connection, { claimedUntil });

    await expect(buildHandler()({ outboxId }, firstOfEight)).rejects.toBeInstanceOf(OutboxRowBusyError);
    expect(mailer.sent).toHaveLength(0);

    const afterLease = new FakeClock(new Date(OUTBOX_FIXTURE_NOW.getTime() + 61_000));
    await buildHandler(afterLease)({ outboxId }, firstOfEight);

    expect(mailer.sent).toHaveLength(1);
    expect((await readOutboxRow(connection, outboxId))?.status).toBe("SENT");
  });

  it("returns without error when the row closed between the first read and the claim", async () => {
    const claimedUntil = new Date(OUTBOX_FIXTURE_NOW.getTime() + 30_000);
    const { outboxId } = await createOutboxFixture(connection, { claimedUntil });
    const staleRow = await readOutboxRow(connection, outboxId);
    await connection.model(OUTBOX_MODEL).updateOne({ _id: outboxId }, { $set: { status: "SENT" } });
    jest
      .spyOn(connection.model(OUTBOX_MODEL), "findById")
      .mockImplementationOnce(() => ({ lean: () => ({ exec: () => Promise.resolve(staleRow) }) }) as never);

    await expect(buildHandler()({ outboxId }, firstOfEight)).resolves.toBeUndefined();

    expect(mailer.sent).toHaveLength(0);
  });

  it("logs one line without the payload and does not throw for an invalid payload", async () => {
    await buildHandler()({ outboxId: "not-an-id" }, firstOfEight);
    await buildHandler()({ outboxId: "0123456789abcdef01234567", extra: OUTBOX_FIXTURE_ADDRESS }, firstOfEight);

    expect(logLines).toHaveLength(2);
    expect(JSON.parse(logLines[0] ?? "")).toMatchObject({ errorName: "ZodError" });
    expect(logLines.join("")).not.toContain("not-an-id");
    expect(logLines.join("")).not.toContain(OUTBOX_FIXTURE_ADDRESS);
    expect(mailer.sent).toHaveLength(0);
  });
});
