import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Types, type Connection } from "mongoose";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { OUTBOX_MODEL } from "#src/modules/notifications/outbox-model";
import { writeOutboxEvent, type OutboxEventInput } from "#src/modules/notifications/outbox-writer";

describe("writeOutboxEvent", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await Promise.all(Object.values(connection.models).map((model) => model.createCollection()));
    await syncAllIndexes(connection);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  const buildEvent = (data: Record<string, unknown>, eventKey = "password-reset:x"): OutboxEventInput => ({
    eventKey,
    event: "PasswordResetRequested",
    userId: new Types.ObjectId(),
    to: "anna@example.com",
    template: "password-reset",
    data,
    createdAt: new Date("2027-03-01T10:00:00Z"),
  });

  it("stores one PENDING row when the same eventKey is written in two committed transactions", async () => {
    await connection.transaction((session) => writeOutboxEvent(connection, session, buildEvent({ resetUrl: "first" })));
    await connection.transaction(async (session) => {
      await writeOutboxEvent(connection, session, buildEvent({ resetUrl: "second" }));
      await writeOutboxEvent(connection, session, buildEvent({ resetUrl: "other" }, "password-reset:y"));
    });

    const otherRows = await connection.model(OUTBOX_MODEL).find({ eventKey: "password-reset:y" }).lean();
    expect(otherRows).toHaveLength(1);
    const rows = await connection.model(OUTBOX_MODEL).find({ eventKey: "password-reset:x" }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      status: "PENDING",
      template: "password-reset",
      to: "anna@example.com",
      data: { resetUrl: "first" },
      enqueuedAt: null,
      claimedUntil: null,
      lastError: null,
      sentAt: null,
    });
  });
});
