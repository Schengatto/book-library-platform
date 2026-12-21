import { randomUUID } from "node:crypto";
import { Types, type Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../../support/create-test-app";
import { BORROWING_MODEL } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { insertBorrowingRows } from "../../../support/borrowing-fixtures";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { TEST_APP_BASE_URL, loginAs, loginWithEmail } from "../../../support/login-as";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const HOUR_MS = 3_600_000;

describe("member borrowing routes", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  const clock = new FakeClock(FIXTURE_NOW);

  const postCancel = (borrowingId: string, cookie?: string, body: object = {}) => {
    const call = request(app)
      .post(`/api/v1/borrowings/${borrowingId}/cancel`)
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .send(body);
    return cookie === undefined ? call : call.set("Cookie", cookie);
  };

  const getBorrowings = (cookie?: string, query = "") => {
    const call = request(app).get(`/api/v1/me/borrowings${query}`);
    return cookie === undefined ? call : call.set("Cookie", cookie);
  };

  const createLoginableMember = async () => {
    const email = `member-${randomUUID()}@library.test`;
    const memberId = await createMemberFixture(connection, { email, loginable: true });
    return { memberId, cookie: await loginWithEmail(app, email) };
  };

  const hoursBeforeNow = (index: number) => new Date(FIXTURE_NOW.getTime() - (index + 1) * HOUR_MS);

  const insertHistory = async (memberId: string, count: number, heldAtOf = hoursBeforeNow) => {
    const referenceId = new Types.ObjectId(await createReferenceFixture(connection));
    await insertBorrowingRows(
      connection,
      Array.from({ length: count }, (_, index) => ({
        memberId: new Types.ObjectId(memberId),
        referenceId,
        status: "RETURNED" as const,
        active: false,
        heldAt: heldAtOf(index),
        closedAt: FIXTURE_NOW,
      })),
    );
  };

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

  beforeEach(() => {
    clock.set(FIXTURE_NOW);
  });

  afterAll(async () => {
    await database.stop();
  });

  describe("POST /borrowings/:id/cancel", () => {
    it("answers 401 without a session cookie", async () => {
      const response = await postCancel(new Types.ObjectId().toHexString());

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    });

    it("answers 403 FORBIDDEN to a librarian", async () => {
      const response = await postCancel(new Types.ObjectId().toHexString(), await loginAs(app, connection, "LIBRARIAN"));

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
    });

    it("answers 400 VALIDATION_ERROR when the body has unknown keys", async () => {
      const { cookie } = await createLoginableMember();

      const response = await postCancel(new Types.ObjectId().toHexString(), cookie, { extra: true });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("answers 200 with the cancelled borrowing", async () => {
      const { memberId, cookie } = await createLoginableMember();
      const referenceId = await createReferenceFixture(connection);
      const borrowing = await placeHoldFixture(connection, memberId, referenceId);

      const response = await postCancel(borrowing._id.toHexString(), cookie);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ id: borrowing._id.toHexString(), status: "CANCELLED", referenceId, lateDaysPosted: 0, lateFeesCents: 0 });
    });

    it("answers 409 HOLD_EXPIRED when the hold passed its 48 hours", async () => {
      const { memberId, cookie } = await createLoginableMember();
      const referenceId = await createReferenceFixture(connection);
      const hold = await placeHoldFixture(connection, memberId, referenceId);
      clock.advance({ hours: 49 });

      const response = await postCancel(hold._id.toHexString(), cookie);

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("HOLD_EXPIRED");
    });

    it("answers 404 NOT_FOUND for an unknown borrowing", async () => {
      const { cookie } = await createLoginableMember();

      const response = await postCancel(new Types.ObjectId().toHexString(), cookie);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("NOT_FOUND");
    });
  });

  describe("GET /me/borrowings", () => {
    it("answers 401 without a session cookie", async () => {
      expect((await getBorrowings()).status).toBe(401);
    });

    it("answers 403 FORBIDDEN to a librarian", async () => {
      const response = await getBorrowings(await loginAs(app, connection, "LIBRARIAN"));

      expect(response.status).toBe(403);
    });

    it("answers 400 VALIDATION_ERROR for an unknown query key and for a malformed cursor", async () => {
      const { cookie } = await createLoginableMember();

      const unknownKey = await getBorrowings(cookie, "?page=2");
      const malformedCursor = await getBorrowings(cookie, "?cursor=not-a-cursor");

      expect(unknownKey.body.error.code).toBe("VALIDATION_ERROR");
      expect(malformedCursor.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("answers empty lists for a member without borrowings", async () => {
      const { cookie } = await createLoginableMember();

      const response = await getBorrowings(cookie);

      expect(response.body).toEqual({ holds: [], loans: [], history: { items: [], nextCursor: null }, waitlist: [], pastWaitlist: [] });
    });

    it("shows a hold past its expiry as EXPIRED before the job runs, and the loan apart from the hold", async () => {
      const { memberId, cookie } = await createLoginableMember();
      const holdReferenceId = await createReferenceFixture(connection);
      const loanReferenceId = await createReferenceFixture(connection);
      const hold = await placeHoldFixture(connection, memberId, holdReferenceId);
      const loan = await placeHoldFixture(connection, memberId, loanReferenceId);
      await connection.model(BORROWING_MODEL).updateOne({ _id: loan._id }, { $set: { status: "ON_LOAN" } });
      clock.advance({ hours: 49 });

      const response = await getBorrowings(cookie);

      expect(response.body.holds).toEqual([expect.objectContaining({ id: hold._id.toHexString(), status: "EXPIRED" })]);
      expect(response.body.loans).toEqual([expect.objectContaining({ id: loan._id.toHexString(), status: "ON_LOAN" })]);
    });

    it("lists the history newest first in pages of 20 with a cursor to the next page", async () => {
      const { memberId, cookie } = await createLoginableMember();
      await insertHistory(memberId, 25);

      const firstPage = await getBorrowings(cookie);
      const secondPage = await getBorrowings(cookie, `?cursor=${firstPage.body.history.nextCursor as string}`);

      const firstHeldAt = (firstPage.body.history.items as { heldAt: string }[]).map(({ heldAt }) => heldAt);
      const secondHeldAt = (secondPage.body.history.items as { heldAt: string }[]).map(({ heldAt }) => heldAt);
      expect(firstHeldAt).toHaveLength(20);
      expect(secondHeldAt).toHaveLength(5);
      expect([...firstHeldAt, ...secondHeldAt]).toEqual([...firstHeldAt, ...secondHeldAt].sort().reverse());
      expect(secondPage.body.history.nextCursor).toBeNull();
    });

    it("continues the history page after rows sharing the same heldAt without repeating or skipping any", async () => {
      const { memberId, cookie } = await createLoginableMember();
      await insertHistory(memberId, 25, () => FIXTURE_NOW);

      const firstPage = await getBorrowings(cookie);
      const secondPage = await getBorrowings(cookie, `?cursor=${firstPage.body.history.nextCursor as string}`);

      const idsOf = (page: { body: { history: { items: { id: string }[] } } }) => page.body.history.items.map(({ id }) => id);
      const storedIds = (await connection.model(BORROWING_MODEL).find({ memberId }).lean()).map(({ _id }) => _id.toHexString());
      expect(idsOf(secondPage)).toHaveLength(5);
      expect([...idsOf(firstPage), ...idsOf(secondPage)]).toEqual([...storedIds].sort().reverse());
    });

    it("answers a last page of exactly 20 rows without a cursor", async () => {
      const { memberId, cookie } = await createLoginableMember();
      await insertHistory(memberId, 20);

      const response = await getBorrowings(cookie);

      expect(response.body.history.items).toHaveLength(20);
      expect(response.body.history.nextCursor).toBeNull();
    });

    it("returns only the borrowings of the member who asks", async () => {
      const { cookie } = await createLoginableMember();
      const other = await createLoginableMember();
      await insertHistory(other.memberId, 3);

      const response = await getBorrowings(cookie);

      expect(response.body.history.items).toEqual([]);
    });
  });
});
