import { randomUUID } from "node:crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request, { type Response } from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { TEST_APP_BASE_URL, TEST_PASSWORD, createUserWithPassword } from "../../support/login-as";
import { uniformRateLimits } from "../../support/rate-limits";

describe("rate limits on the auth routes", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  let addressCounter = 0;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
    app = createTestApp({
      connection,
      logger: createLogger("silent"),
      businessClock: new FakeClock(new Date("2027-03-01T10:00:00Z")),
      realClock: systemRealClock,
      appBaseUrl: TEST_APP_BASE_URL,
      paymentWebhookSecret: "test-webhook-secret",
      trustProxyHops: 1,
      rateLimits: uniformRateLimits(2),
    });
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  const newAddress = () => `203.0.113.${String(++addressCounter)}`;
  const newEmail = () => `${randomUUID()}@library.test`;

  const post = (path: string, address: string, body: object) =>
    request(app)
      .post(`/api/v1/auth/${path}`)
      .set("X-Forwarded-For", address)
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .send(body);

  const login = (address: string, email: string, password = "wrong password") => post("login", address, { email, password });

  function expectRateLimited(response: Response): void {
    expect(response.status).toBe(429);
    expect(Number(response.headers["retry-after"])).toBeGreaterThanOrEqual(1);
    expect(Number(response.headers["retry-after"])).toBeLessThanOrEqual(15 * 60);
    expect(response.body).toEqual({
      error: { code: "RATE_LIMITED", message: expect.any(String), details: {} },
    });
  }

  it("refuses the third login from one address in the window", async () => {
    const address = newAddress();

    const first = await login(address, newEmail());
    const second = await login(address, newEmail());
    const third = await login(address, newEmail());

    expect([first.status, second.status]).toEqual([401, 401]);
    expectRateLimited(third);
  });

  it("refuses the third login on one email from two addresses, whatever its case", async () => {
    const email = newEmail();
    const firstAddress = newAddress();

    await login(firstAddress, email);
    await login(firstAddress, email);
    const fromSecondAddress = await login(newAddress(), email.toUpperCase());

    expectRateLimited(fromSecondAddress);
  });

  it("does not limit a different email once one account is limited", async () => {
    const email = newEmail();
    await login(newAddress(), email);
    await login(newAddress(), email);
    expectRateLimited(await login(newAddress(), email));

    const otherEmail = await login(newAddress(), newEmail());

    expect(otherEmail.status).toBe(401);
  });

  it("publishes no rate limit header on an answered login", async () => {
    const { email } = await createUserWithPassword(connection, "MEMBER");

    const responses = [await login(newAddress(), email, TEST_PASSWORD), await login(newAddress(), email)];

    expect(responses.map((response) => response.status)).toEqual([200, 401]);
    const headerNames = responses.flatMap((response) => Object.keys(response.headers));
    expect(headerNames.filter((name) => name.includes("ratelimit"))).toEqual([]);
  });

  it("does not count successful logins against the account", async () => {
    const { email } = await createUserWithPassword(connection, "MEMBER");
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 3; attempt += 1) {
      statuses.push((await login(newAddress(), email, TEST_PASSWORD)).status);
    }

    expect(statuses).toEqual([200, 200, 200]);
  });

  it("refuses the third sign-up from one address", async () => {
    const address = newAddress();
    const signUp = () => post("signup", address, { email: newEmail(), password: "0123456789" });

    expect((await signUp()).status).toBe(201);
    expect((await signUp()).status).toBe(201);
    expectRateLimited(await signUp());
  });

  it("refuses the third reset request from one address", async () => {
    const address = newAddress();
    const requestReset = () => post("password-reset/request", address, { email: newEmail() });

    expect((await requestReset()).status).toBe(202);
    expect((await requestReset()).status).toBe(202);
    expectRateLimited(await requestReset());
  });

  it("refuses the third reset request on one email from two addresses", async () => {
    const email = newEmail();
    const firstAddress = newAddress();
    const requestReset = (address: string) => post("password-reset/request", address, { email });

    await requestReset(firstAddress);
    await requestReset(firstAddress);

    expectRateLimited(await requestReset(newAddress()));
  });

  it("refuses the third reset confirm from one address", async () => {
    const address = newAddress();
    const confirmReset = () => post("password-reset/confirm", address, { token: "short", password: "0123456789" });

    expect((await confirmReset()).status).toBe(400);
    expect((await confirmReset()).status).toBe(400);
    expectRateLimited(await confirmReset());
  });

  it("never limits /auth/me", async () => {
    const address = newAddress();
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await request(app).get("/api/v1/auth/me").set("X-Forwarded-For", address);
      statuses.push(response.status);
    }

    expect(statuses).toEqual([401, 401, 401, 401, 401]);
  });
});
