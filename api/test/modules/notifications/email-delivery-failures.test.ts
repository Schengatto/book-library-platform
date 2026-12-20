import type { Connection } from "mongoose";
import { createEmailDelivery } from "#src/modules/notifications/email-delivery";
import { OUTBOX_MODEL } from "#src/modules/notifications/outbox-model";
import { describeSendError, EmailSendError } from "#src/modules/notifications/send-error";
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
  readOutboxRow,
} from "../../support/outbox-fixtures";

describe("email delivery failures", () => {
  let database: TestDatabase;
  let connection: Connection;
  let mailer: RecordingMailer;
  let logLines: string[];
  let handler: JobHandler;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  beforeEach(() => {
    mailer = new RecordingMailer();
    const capture = createLogCapture();
    logLines = capture.lines;
    handler = createEmailDelivery({
      connection,
      mailer,
      realClock: new FakeClock(OUTBOX_FIXTURE_NOW),
      logger: capture.logger,
      appBaseUrl: OUTBOX_FIXTURE_APP_BASE_URL,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const firstOfEight = { attemptsMade: 0, attempts: 8 };
  const lastOfEight = { attemptsMade: 7, attempts: 8 };

  const smtpRejection = () =>
    Object.assign(new Error(`550 rejected ${OUTBOX_FIXTURE_ADDRESS}`), { code: "EENVELOPE", responseCode: 550 });

  async function rejectionOf(promise: Promise<void>): Promise<EmailSendError> {
    const error: unknown = await promise.then(
      () => undefined,
      (rejection: unknown) => rejection,
    );
    expect(error).toBeInstanceOf(EmailSendError);
    return error as EmailSendError;
  }

  it("releases the claim, keeps the status and rethrows a sanitized error on an early send error", async () => {
    const { outboxId } = await createOutboxFixture(connection);
    const failure = smtpRejection();
    mailer.failNextWith(failure);

    const thrown = await rejectionOf(handler({ outboxId }, firstOfEight));

    expect(thrown.message).toBe(describeSendError(failure));
    expect(thrown.message).not.toContain(OUTBOX_FIXTURE_ADDRESS);
    expect(thrown.code).toBe("EENVELOPE");
    expect(await readOutboxRow(connection, outboxId)).toMatchObject({
      status: "QUEUED",
      claimedUntil: null,
      lastError: null,
    });
    expect(logLines).toHaveLength(0);
  });

  it("fails the row, logs once and rethrows a sanitized error on the last attempt", async () => {
    const { outboxId, eventKey } = await createOutboxFixture(connection);
    const failure = smtpRejection();
    mailer.failNextWith(failure);

    const thrown = await rejectionOf(handler({ outboxId }, lastOfEight));

    expect(thrown.message).not.toContain(OUTBOX_FIXTURE_ADDRESS);
    const row = await readOutboxRow(connection, outboxId);
    expect(row).toMatchObject({ status: "FAILED", lastError: describeSendError(failure), claimedUntil: null });
    expect(row?.lastError).not.toContain(OUTBOX_FIXTURE_ADDRESS);
    expect(row?.data).not.toHaveProperty("resetUrl");
    expect(logLines).toHaveLength(1);
    expect(JSON.parse(logLines[0] ?? "")).toMatchObject({
      outboxId,
      eventKey,
      template: "password-reset",
      attemptsMade: 7,
      errorName: "Error",
      errorCode: "EENVELOPE",
    });
    expect(logLines[0]).not.toContain(OUTBOX_FIXTURE_ADDRESS);
    expect(logLines[0]).not.toContain("secret-token");
  });

  it("fails the row when saving SENT fails on the last attempt", async () => {
    const { outboxId } = await createOutboxFixture(connection);
    jest.spyOn(connection.model(OUTBOX_MODEL), "updateOne").mockRejectedValueOnce(new Error("write failed"));

    await rejectionOf(handler({ outboxId }, lastOfEight));

    expect(await readOutboxRow(connection, outboxId)).toMatchObject({ status: "FAILED", claimedUntil: null });
  });

  it("releases the claim when saving SENT fails on an earlier attempt", async () => {
    const { outboxId } = await createOutboxFixture(connection);
    jest.spyOn(connection.model(OUTBOX_MODEL), "updateOne").mockRejectedValueOnce(new Error("write failed"));

    await rejectionOf(handler({ outboxId }, firstOfEight));

    expect(await readOutboxRow(connection, outboxId)).toMatchObject({ status: "QUEUED", claimedUntil: null });
  });

  it.each([
    ["a link to another origin", { template: "password-reset", data: { resetUrl: "https://elsewhere.test/x" } }, "ForeignResetUrlError"],
    ["an unknown template", { template: "no-such-template" }, "UnknownTemplateError"],
    ["data of the wrong shape", { template: "hold-ready", data: { title: 1 } }, "ZodError"],
  ])("fails a row with %s on the first attempt without rethrowing", async (_label, options, expectedError) => {
    const { outboxId } = await createOutboxFixture(connection, options);

    await handler({ outboxId }, firstOfEight);

    expect(mailer.sent).toHaveLength(0);
    const row = await readOutboxRow(connection, outboxId);
    expect(row).toMatchObject({ status: "FAILED", lastError: expectedError, claimedUntil: null });
    expect(row?.data).not.toHaveProperty("resetUrl");
    expect(logLines).toHaveLength(1);
    expect(logLines[0]).not.toContain("elsewhere.test");
  });
});
