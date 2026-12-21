import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../../support/create-test-app";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { TEST_APP_BASE_URL, loginAs, loginWithEmail } from "../../../support/login-as";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";
import { insertWaitlistEntry } from "../../../support/waitlist-fixtures";

describe("waitlist reads wiring", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;

  const createLoginableMember = async (): Promise<{ memberId: string; cookie: string }> => {
    const email = `member-${randomUUID()}@library.test`;
    const memberId = await createMemberFixture(connection, { email, loginable: true });
    return { memberId, cookie: await loginWithEmail(app, email) };
  };

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    const clock = new FakeClock(FIXTURE_NOW);
    app = createTestApp({
      connection,
      logger: createLogger("silent"),
      businessClock: clock,
      realClock: clock,
      appBaseUrl: TEST_APP_BASE_URL,
      paymentWebhookSecret: "test-webhook-secret",
    });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("shows myWaitlist with a position to the waiting member, and null to a librarian", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    const member = await createLoginableMember();
    await insertWaitlistEntry(connection, { referenceId, memberId: member.memberId });
    const librarianCookie = await loginAs(app, connection, "LIBRARIAN");

    const asMember = await request(app).get(`/api/v1/references/${referenceId}`).set("Cookie", member.cookie);
    const asLibrarian = await request(app).get(`/api/v1/references/${referenceId}`).set("Cookie", librarianCookie);

    expect(asMember.body.myWaitlist).toEqual({ position: expect.any(Number) });
    expect(asLibrarian.body.myWaitlist).toBeNull();
  });

  it("lists the WAITING entry in waitlist and the closed ones in pastWaitlist, newest first and at most 20", async () => {
    const waitedReferenceId = await createReferenceFixture(connection, { copies: 1, committed: 1 });
    const member = await createLoginableMember();
    await insertWaitlistEntry(connection, { referenceId: waitedReferenceId, memberId: member.memberId });
    for (let index = 0; index < 22; index += 1) {
      await insertWaitlistEntry(connection, {
        referenceId: await createReferenceFixture(connection),
        memberId: member.memberId,
        status: index % 2 === 0 ? "LEFT" : "CANCELLED",
        closedAt: new Date(FIXTURE_NOW.getTime() + index * 1000),
      });
    }

    const response = await request(app).get("/api/v1/me/borrowings").set("Cookie", member.cookie);

    expect(response.body.waitlist).toEqual([
      expect.objectContaining({ referenceId: waitedReferenceId, status: "WAITING", position: expect.any(Number) }),
    ]);
    const closedAts = response.body.pastWaitlist.map((entry: { closedAt: string }) => entry.closedAt);
    expect(closedAts).toHaveLength(20);
    expect(closedAts[0]).toBe(new Date(FIXTURE_NOW.getTime() + 21 * 1000).toISOString());
    expect(closedAts).toEqual([...closedAts].sort().reverse());
  });
});
