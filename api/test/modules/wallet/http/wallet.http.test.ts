import { randomUUID } from "node:crypto";
import { Types, type Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../../support/create-test-app";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { fundMember } from "../../../support/fund-member";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { seedLateFeeRows } from "../../../support/late-fee-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { TEST_APP_BASE_URL, loginAs, loginWithEmail } from "../../../support/login-as";
import { TEST_WEBHOOK_SECRET } from "../../../support/payment-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const MINUTE_MS = 60_000;

describe("wallet query route", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;

  const get = (path: string, cookie?: string) => {
    const call = request(app).get(path);
    return cookie ? call.set("Cookie", cookie) : call;
  };

  const loginMember = async (balanceCents = 1000): Promise<{ memberId: string; cookie: string }> => {
    const email = `member-${randomUUID()}@library.test`;
    const memberId = await createMemberFixture(connection, { email, loginable: true, balanceCents });
    return { memberId, cookie: await loginWithEmail(app, email) };
  };

  const placeHold = async (memberId: string, title: string): Promise<string> => {
    const referenceId = await createReferenceFixture(connection, { title });
    return (await placeHoldFixture(connection, memberId, referenceId))._id.toHexString();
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
      paymentWebhookSecret: TEST_WEBHOOK_SECRET,
    });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("answers the balance and three lines with the late days of one loan grouped", async () => {
    const { memberId, cookie } = await loginMember();
    const borrowingId = await placeHold(memberId, "Clara Callan");
    await seedLateFeeRows(connection, memberId, borrowingId, 15, 700);

    const response = await get("/api/v1/me/wallet", cookie);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.balanceCents).toBe(400);
    expect(response.body.nextCursor).toBeNull();
    expect(response.body.lines).toEqual([
      {
        kind: "LATE_FEES",
        borrowingId,
        title: "Clara Callan",
        days: 15,
        totalCents: -300,
        lastAt: expect.any(String),
      },
      expect.objectContaining({ kind: "TRANSACTION", type: "HOLD_FEE", amountCents: -300, title: "Clara Callan" }),
      expect.objectContaining({ kind: "TRANSACTION", type: "TOP_UP", amountCents: 1000, title: null }),
    ]);
    await expectLedgerConsistent(connection);
  });

  it("pages 25 transactions in two pages without repeating a line", async () => {
    const { memberId, cookie } = await loginMember(0);
    for (let index = 0; index < 25; index += 1) {
      await fundMember(connection, memberId, 100, FIXTURE_NOW);
    }

    const first = await get("/api/v1/me/wallet", cookie);
    const second = await get(`/api/v1/me/wallet?cursor=${encodeURIComponent(first.body.nextCursor)}`, cookie);

    const ids = [...first.body.lines, ...second.body.lines].map((line: { id: string }) => line.id);
    expect(first.body.lines).toHaveLength(20);
    expect(second.body.lines).toHaveLength(5);
    expect(second.body.nextCursor).toBeNull();
    expect(new Set(ids).size).toBe(25);
    expect(ids).toEqual([...ids].sort().reverse());
  });

  it("shows a late fee group once with all its days, on the page of its newest row", async () => {
    const { memberId, cookie } = await loginMember(0);
    const borrowingId = new Types.ObjectId().toHexString();
    for (let index = 0; index < 25; index += 1) {
      await fundMember(connection, memberId, 100, new Date(FIXTURE_NOW.getTime() + index * MINUTE_MS));
    }
    const groupInstants = [1.5, 3.5, 20].map((minutes) => new Date(FIXTURE_NOW.getTime() + minutes * MINUTE_MS));
    await seedLateFeeRows(connection, memberId, borrowingId, 3, 2500, (index) => groupInstants[index] ?? FIXTURE_NOW);

    const first = await get("/api/v1/me/wallet", cookie);
    const second = await get(`/api/v1/me/wallet?cursor=${encodeURIComponent(first.body.nextCursor)}`, cookie);

    const groupsOf = (lines: { kind: string }[]) => lines.filter((line) => line.kind === "LATE_FEES");
    expect(groupsOf(first.body.lines)).toEqual([
      expect.objectContaining({ borrowingId, days: 3, totalCents: -60 }),
    ]);
    expect(first.body.lines).toHaveLength(20);
    expect(groupsOf(second.body.lines)).toEqual([]);
    expect(second.body.lines).toHaveLength(6);
    expect(second.body.nextCursor).toBeNull();
  });

  it("answers the late fee rows of an own loan in pages of 50", async () => {
    const { memberId, cookie } = await loginMember();
    const borrowingId = await placeHold(memberId, "Clara Callan");
    await seedLateFeeRows(connection, memberId, borrowingId, 51, 700);
    const path = `/api/v1/me/wallet?lateFeesOf=${borrowingId}`;

    const first = await get(path, cookie);
    const second = await get(`${path}&cursor=${encodeURIComponent(first.body.nextCursor)}`, cookie);

    expect(first.body.rows).toHaveLength(50);
    expect(first.body.rows[0]).toEqual({
      id: expect.any(String),
      amountCents: -20,
      day: "2027-05-21",
      createdAt: expect.any(String),
    });
    expect(second.body.rows).toHaveLength(1);
    expect(second.body.nextCursor).toBeNull();
  });

  it("answers no rows for an own loan without late fees", async () => {
    const { memberId, cookie } = await loginMember();
    const borrowingId = await placeHold(memberId, "Clara Callan");

    const response = await get(`/api/v1/me/wallet?lateFeesOf=${borrowingId}`, cookie);

    expect(response.body).toEqual({ rows: [], nextCursor: null });
  });

  it("answers 404 NOT_FOUND for the loan of another member", async () => {
    const owner = await loginMember();
    const borrowingId = await placeHold(owner.memberId, "Clara Callan");
    const { cookie } = await loginMember();

    const response = await get(`/api/v1/me/wallet?lateFeesOf=${borrowingId}`, cookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it.each([
    ["undecodable", "cursor=not-a-cursor"],
    ["empty", "cursor="],
    ["oversized", `cursor=${"a".repeat(601)}`],
    ["undecodable on a late fee page", `lateFeesOf=${new Types.ObjectId().toHexString()}&cursor=!!!`],
  ])(
    "answers 400 VALIDATION_ERROR for an %s cursor",
    async (_label, query) => {
      const { cookie } = await loginMember();

      const response = await get(`/api/v1/me/wallet?${query}`, cookie);

      expect(response.status).toBe(400);
      expect(response.body.error).toMatchObject({ code: "VALIDATION_ERROR", details: { field: "cursor" } });
    },
  );

  it("answers 403 FORBIDDEN to a librarian", async () => {
    const response = await get("/api/v1/me/wallet", await loginAs(app, connection, "LIBRARIAN"));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("answers 401 UNAUTHENTICATED without a session", async () => {
    const response = await get("/api/v1/me/wallet");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });
});
