import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { createMemberFixture, createReferenceFixture } from "../../support/circulation-fixtures";
import { TEST_APP_BASE_URL, loginAs } from "../../support/login-as";
import { insertWaitlistEntry } from "../../support/waitlist-fixtures";

describe("catalogue routes wired to the waitlist", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  let librarianCookie: string;

  const write = (method: "patch" | "delete", referenceId: string) =>
    request(app)
      [method](`/api/v1/references/${referenceId}`)
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .set("Cookie", librarianCookie);

  const statusOf = async (entryId: unknown) =>
    (await connection.model<WaitlistEntryRecord>(WAITLIST_MODEL).findById(entryId).lean().exec())?.status;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
    const clock = new FakeClock(new Date("2027-03-01T10:00:00Z"));
    app = createTestApp({
      connection,
      logger: createLogger("silent"),
      businessClock: clock,
      realClock: clock,
      appBaseUrl: TEST_APP_BASE_URL,
      paymentWebhookSecret: "test-webhook-secret",
    });
    librarianCookie = await loginAs(app, connection, "LIBRARIAN");
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it("accepts a copies increase on a reference with a waitlist", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    await insertWaitlistEntry(connection, { referenceId, memberId: await createMemberFixture(connection) });

    const response = await write("patch", referenceId).send({ copies: 2 });

    expect(response.status).toBe(200);
  });

  it("opens no transaction when the edit leaves the copies alone", async () => {
    const referenceId = await createReferenceFixture(connection);
    const transaction = jest.spyOn(connection, "transaction");

    const response = await write("patch", referenceId).send({ title: "Still No Copies" });

    expect(response.status).toBe(200);
    expect(transaction).not.toHaveBeenCalled();
    transaction.mockRestore();
  });

  it("refuses the delete of a reference in use and keeps the entry waiting", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    const entry = await insertWaitlistEntry(connection, { referenceId, memberId: await createMemberFixture(connection) });

    const refused = await write("delete", referenceId);

    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("REFERENCE_IN_USE");
    expect(await statusOf(entry._id)).toBe("WAITING");
  });

  it("deletes an unused reference that has a waitlist", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 0 });
    await insertWaitlistEntry(connection, { referenceId, memberId: await createMemberFixture(connection) });

    const deleted = await write("delete", referenceId);

    expect(deleted.status).toBe(204);
  });
});
