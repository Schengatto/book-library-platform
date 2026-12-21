import { randomUUID } from "node:crypto";
import { Types, type Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../../support/create-test-app";
import { WAITLIST_MODEL, type WaitlistEntryRecord } from "#src/modules/circulation/infrastructure/waitlist-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { createLoanFixture } from "../../../support/loan-fixtures";
import { TEST_APP_BASE_URL, loginAs, loginWithEmail } from "../../../support/login-as";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";
import { readWaitingCount } from "../../../support/waitlist-fixtures";

describe("waitlist routes", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  const clock = new FakeClock(FIXTURE_NOW);

  const send = (method: "post" | "delete", referenceId: string, cookie?: string) => {
    const call = request(app)
      [method](`/api/v1/references/${referenceId}/waitlist`)
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json");
    return cookie === undefined ? call : call.set("Cookie", cookie);
  };

  const createLoginableMember = async (): Promise<{ memberId: string; cookie: string }> => {
    const email = `member-${randomUUID()}@library.test`;
    const memberId = await createMemberFixture(connection, { email, loginable: true });
    return { memberId, cookie: await loginWithEmail(app, email) };
  };

  const createFullReference = () => createReferenceFixture(connection, { copies: 1, committed: 1 });

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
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

  describe("access", () => {
    it("answers 401 without a session cookie", async () => {
      const response = await send("post", await createFullReference());

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    });

    it("answers 403 FORBIDDEN to a librarian on join and leave", async () => {
      const referenceId = await createFullReference();
      const cookie = await loginAs(app, connection, "LIBRARIAN");

      const join = await send("post", referenceId, cookie);
      const leave = await send("delete", referenceId, cookie);

      expect([join.status, leave.status]).toEqual([403, 403]);
      expect(join.body.error.code).toBe("FORBIDDEN");
    });

    it("answers 400 VALIDATION_ERROR when the join body has a field", async () => {
      const { cookie } = await createLoginableMember();

      const response = await send("post", await createFullReference(), cookie).send({ memberId: "x" });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("answers 400 VALIDATION_ERROR when the query has an unknown field", async () => {
      const { cookie } = await createLoginableMember();
      const referenceId = await createFullReference();

      const response = await request(app)
        .delete(`/api/v1/references/${referenceId}/waitlist?memberId=x`)
        .set("Origin", TEST_APP_BASE_URL)
        .set("Content-Type", "application/json")
        .set("Cookie", cookie);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("join", () => {
    it("answers 201 with the WAITING entry and counts it on the reference", async () => {
      const referenceId = await createReferenceFixture(connection, { title: "Dune", author: "Frank Herbert", copies: 1, committed: 1 });
      const first = await createLoginableMember();
      const second = await createLoginableMember();

      const firstJoin = await send("post", referenceId, first.cookie).send({});
      await send("post", referenceId, second.cookie);

      expect(firstJoin.status).toBe(201);
      expect(firstJoin.body).toEqual({
        referenceId,
        isbn: expect.any(String),
        title: "Dune",
        author: "Frank Herbert",
        status: "WAITING",
        position: expect.any(Number),
        joinedAt: FIXTURE_NOW.toISOString(),
      });
      expect(await readWaitingCount(connection, referenceId)).toBe(2);
    });

    it("answers 409 ALREADY_WAITING for the same member and leaves waitingCount unchanged", async () => {
      const referenceId = await createFullReference();
      const { cookie } = await createLoginableMember();
      await send("post", referenceId, cookie);

      const again = await send("post", referenceId, cookie);

      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe("ALREADY_WAITING");
      expect(await readWaitingCount(connection, referenceId)).toBe(1);
    });

    it("answers 409 ALREADY_HAS_REFERENCE for a member with an active borrowing and leaves waitingCount unchanged", async () => {
      const { memberId, cookie } = await createLoginableMember();
      const loan = await createLoanFixture(connection, clock, { memberId, copies: 1 });

      const response = await send("post", loan.referenceId, cookie);

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("ALREADY_HAS_REFERENCE");
      expect(await readWaitingCount(connection, loan.referenceId)).toBe(0);
    });

    it("answers 404 NOT_FOUND for an unknown reference and for an id that is not an ObjectId", async () => {
      const { cookie } = await createLoginableMember();

      const unknown = await send("post", new Types.ObjectId().toHexString(), cookie);
      const malformed = await send("post", "abc", cookie);

      expect([unknown.status, malformed.status]).toEqual([404, 404]);
      expect([unknown.body.error.code, malformed.body.error.code]).toEqual(["NOT_FOUND", "NOT_FOUND"]);
    });
  });

  describe("leave", () => {
    it("answers 204, closes the entry as LEFT and decrements waitingCount once, also when repeated", async () => {
      const referenceId = await createFullReference();
      const stayer = await createLoginableMember();
      const leaver = await createLoginableMember();
      await send("post", referenceId, stayer.cookie);
      await send("post", referenceId, leaver.cookie);

      const first = await send("delete", referenceId, leaver.cookie);
      const countAfterFirst = await readWaitingCount(connection, referenceId);
      const second = await send("delete", referenceId, leaver.cookie);

      expect([first.status, second.status]).toEqual([204, 204]);
      expect(countAfterFirst).toBe(1);
      expect(await readWaitingCount(connection, referenceId)).toBe(1);
      const entry = await connection
        .model<WaitlistEntryRecord>(WAITLIST_MODEL)
        .findOne({ referenceId, memberId: leaver.memberId })
        .lean()
        .orFail()
        .exec();
      expect(entry).toMatchObject({ status: "LEFT", closedAt: FIXTURE_NOW });
    });

    it("answers 204 for a member who never joined and 404 for an id that is not an ObjectId", async () => {
      const referenceId = await createFullReference();
      const { cookie } = await createLoginableMember();

      const neverJoined = await send("delete", referenceId, cookie);
      const malformed = await send("delete", "abc", cookie);

      expect(neverJoined.status).toBe(204);
      expect(await readWaitingCount(connection, referenceId)).toBe(0);
      expect(malformed.status).toBe(404);
    });

    it("lets a member join again after leaving", async () => {
      const referenceId = await createFullReference();
      const { cookie } = await createLoginableMember();
      await send("post", referenceId, cookie);
      await send("delete", referenceId, cookie);

      const rejoin = await send("post", referenceId, cookie);

      expect(rejoin.status).toBe(201);
      expect(await readWaitingCount(connection, referenceId)).toBe(1);
    });
  });
});
