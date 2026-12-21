import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../../support/create-test-app";
import type { PaymentConfirmation } from "#src/modules/wallet/application/confirm-payment";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture } from "../../../support/circulation-fixtures";
import { TEST_APP_BASE_URL } from "../../../support/login-as";
import { TEST_WEBHOOK_SECRET, createPaymentFixture, signedConfirmation } from "../../../support/payment-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("payment callback", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;

  const postCallback = (rawBody: Buffer | string, headers: Record<string, string>) =>
    request(app).post("/api/v1/payments/callback").set("Content-Type", "application/json").set(headers).send(rawBody.toString());

  const callbackHeaders = ({ timestamp, signature }: PaymentConfirmation) => ({
    "X-Timestamp": String(timestamp),
    "X-Signature": String(signature),
  });

  const createPendingPayment = async (amountCents = 2000) =>
    createPaymentFixture(connection, { memberId: await createMemberFixture(connection, { balanceCents: 0 }), amountCents });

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

  it("answers 200 CREDITED and then REPEATED for the same confirmation", async () => {
    const paymentId = await createPendingPayment();
    const confirmation = signedConfirmation({ paymentId, amountCents: 2000 }, FIXTURE_NOW);

    const first = await postCallback(confirmation.rawBody, callbackHeaders(confirmation));
    const second = await postCallback(confirmation.rawBody, callbackHeaders(confirmation));

    expect(first.status).toBe(200);
    expect(first.body).toEqual({ outcome: "CREDITED" });
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ outcome: "REPEATED" });
  });

  it("answers 401 UNAUTHENTICATED when the body changed by one byte", async () => {
    const paymentId = await createPendingPayment();
    const confirmation = signedConfirmation({ paymentId, amountCents: 2000 }, FIXTURE_NOW);
    const tamperedBody = confirmation.rawBody.toString().replace("2000", "2001");

    const response = await postCallback(tamperedBody, callbackHeaders(confirmation));

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("answers 401 when the timestamp is 301 seconds old", async () => {
    const paymentId = await createPendingPayment();
    const confirmation = signedConfirmation({ paymentId, amountCents: 2000 }, new Date(FIXTURE_NOW.getTime() - 301_000));

    const response = await postCallback(confirmation.rawBody, callbackHeaders(confirmation));

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("answers 401 when the signature headers are missing", async () => {
    const paymentId = await createPendingPayment();
    const confirmation = signedConfirmation({ paymentId, amountCents: 2000 }, FIXTURE_NOW);

    const response = await postCallback(confirmation.rawBody, {});

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("answers 409 PAYMENT_MISMATCH when a signed amount differs from the payment", async () => {
    const paymentId = await createPendingPayment(2000);
    const confirmation = signedConfirmation({ paymentId, amountCents: 3000 }, FIXTURE_NOW);

    const response = await postCallback(confirmation.rawBody, callbackHeaders(confirmation));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("PAYMENT_MISMATCH");
  });

  it("answers 400 VALIDATION_ERROR for a signed body with an extra key", async () => {
    const paymentId = await createPendingPayment();
    const confirmation = signedConfirmation({ paymentId, amountCents: 2000, extra: true }, FIXTURE_NOW);

    const response = await postCallback(confirmation.rawBody, callbackHeaders(confirmation));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 413 PAYLOAD_TOO_LARGE for a body above 10 kB", async () => {
    const response = await postCallback("x".repeat(11 * 1024), { "X-Timestamp": "1", "X-Signature": "a" });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });
});
