import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../../support/create-test-app";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture } from "../../../support/circulation-fixtures";
import { TEST_APP_BASE_URL, loginAs, loginWithEmail } from "../../../support/login-as";
import { TEST_WEBHOOK_SECRET, createPaymentFixture } from "../../../support/payment-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("top-up and mock provider routes", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;

  const post = (path: string, cookie: string) =>
    request(app).post(path).set("Origin", TEST_APP_BASE_URL).set("Content-Type", "application/json").set("Cookie", cookie);

  const loginMember = async (): Promise<{ memberId: string; cookie: string }> => {
    const email = `member-${randomUUID()}@library.test`;
    const memberId = await createMemberFixture(connection, { email, loginable: true, balanceCents: 0 });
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
      paymentWebhookSecret: TEST_WEBHOOK_SECRET,
    });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("answers 201 with a pending payment for a valid amount", async () => {
    const { cookie } = await loginMember();

    const response = await post("/api/v1/me/wallet/top-ups", cookie).send({ amountCents: 2000 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ paymentId: expect.stringMatching(/^pay_[0-9a-f]{24}$/), amountCents: 2000, status: "PENDING" });
  });

  it.each([99, 50_001])("answers 400 VALIDATION_ERROR for an amount of %i cents", async (amountCents) => {
    const { cookie } = await loginMember();

    const response = await post("/api/v1/me/wallet/top-ups", cookie).send({ amountCents });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 403 FORBIDDEN to a librarian", async () => {
    const response = await post("/api/v1/me/wallet/top-ups", await loginAs(app, connection, "LIBRARIAN")).send({ amountCents: 2000 });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("answers 200 with both outcomes when a member pays through the mock provider", async () => {
    const { memberId, cookie } = await loginMember();
    const paymentId = await createPaymentFixture(connection, { memberId });

    const response = await post(`/api/v1/mock-provider/pay/${paymentId}`, cookie).send({});

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ outcomes: ["CREDITED", "REPEATED"] });
  });

  it("answers 401 UNAUTHENTICATED to a mock payment without session and 403 FORBIDDEN to a librarian", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 0 });
    const paymentId = await createPaymentFixture(connection, { memberId });
    const path = `/api/v1/mock-provider/pay/${paymentId}`;

    const withoutSession = await request(app)
      .post(path)
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .send({});
    const asLibrarian = await post(path, await loginAs(app, connection, "LIBRARIAN")).send({});

    expect(withoutSession.status).toBe(401);
    expect(withoutSession.body.error.code).toBe("UNAUTHENTICATED");
    expect(asLibrarian.status).toBe(403);
    expect(asLibrarian.body.error.code).toBe("FORBIDDEN");
  });

  it("answers 404 NOT_FOUND when the payment belongs to another member", async () => {
    const owner = await createMemberFixture(connection, { balanceCents: 0 });
    const paymentId = await createPaymentFixture(connection, { memberId: owner });
    const { cookie } = await loginMember();

    const response = await post(`/api/v1/mock-provider/pay/${paymentId}`, cookie).send({});

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
