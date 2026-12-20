import type { Connection } from "mongoose";
import { createEmailDelivery } from "#src/modules/notifications/email-delivery";
import { OUTBOX_MODEL } from "#src/modules/notifications/outbox-model";
import { EmailSendError, OutboxRowBusyError } from "#src/modules/notifications/send-error";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogCapture, GatedMailer } from "../../support/email-delivery-harness";
import { startReplicaSetDatabase, type TestDatabase } from "../../support/replica-set-database";
import {
  createOutboxFixture,
  OUTBOX_FIXTURE_APP_BASE_URL,
  OUTBOX_FIXTURE_NOW,
  readOutboxRow,
} from "../../support/outbox-fixtures";

describe("email delivery with two workers on one row", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  const firstOfEight = { attemptsMade: 0, attempts: 8 };
  const lastOfEight = { attemptsMade: 7, attempts: 8 };

  function buildHandler(mailer: GatedMailer, now = OUTBOX_FIXTURE_NOW, logger = createLogCapture().logger) {
    return createEmailDelivery({
      connection,
      mailer,
      realClock: new FakeClock(now),
      logger,
      appBaseUrl: OUTBOX_FIXTURE_APP_BASE_URL,
    });
  }

  it("sends one email, makes the second worker wait, and sends nothing on its retry", async () => {
    const mailer = new GatedMailer();
    const handler = buildHandler(mailer);
    const { outboxId } = await createOutboxFixture(connection);

    const firstWorker = handler({ outboxId }, firstOfEight);
    await mailer.sendStarted;
    await expect(handler({ outboxId }, firstOfEight)).rejects.toBeInstanceOf(OutboxRowBusyError);
    mailer.release();
    await firstWorker;
    await handler({ outboxId }, { attemptsMade: 1, attempts: 8 });

    expect(mailer.sent).toHaveLength(1);
    expect((await readOutboxRow(connection, outboxId))?.status).toBe("SENT");
  });

  it("does not overwrite a row that became SENT while its send was failing on the last attempt", async () => {
    const mailer = new GatedMailer();
    const { outboxId } = await createOutboxFixture(connection);

    const worker = buildHandler(mailer)({ outboxId }, lastOfEight);
    const outcome = worker.catch((error: unknown) => error);
    await mailer.sendStarted;
    await connection.model(OUTBOX_MODEL).updateOne({ _id: outboxId }, { $set: { status: "SENT" } });
    mailer.release(new Error("connection reset"));

    expect(await outcome).toBeInstanceOf(EmailSendError);
    expect((await readOutboxRow(connection, outboxId))?.status).toBe("SENT");
  });

  it("does not clear the claim of a second worker when the first one, whose lease expired, fails", async () => {
    const logA = createLogCapture();
    const mailerA = new GatedMailer();
    const mailerB = new GatedMailer();
    const secondWorkerStart = new Date(OUTBOX_FIXTURE_NOW.getTime() + 61_000);
    const { outboxId } = await createOutboxFixture(connection);

    const outcomeA = buildHandler(mailerA, OUTBOX_FIXTURE_NOW, logA.logger)({ outboxId }, lastOfEight).catch((error: unknown) => error);
    await mailerA.sendStarted;
    const workerB = buildHandler(mailerB, secondWorkerStart)({ outboxId }, firstOfEight);
    await mailerB.sendStarted;
    mailerA.release(new Error("connection reset"));

    expect(await outcomeA).toBeInstanceOf(EmailSendError);
    expect(logA.lines).toHaveLength(0);
    expect((await readOutboxRow(connection, outboxId))?.claimedUntil).toEqual(
      new Date(secondWorkerStart.getTime() + 60_000),
    );
    mailerB.release();
    await workerB;
    expect((await readOutboxRow(connection, outboxId))?.status).toBe("SENT");
  });
});
