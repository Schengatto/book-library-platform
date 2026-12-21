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

describe("rate limits on account deletion", () => {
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

  const newAddress = () => `198.51.100.${String(++addressCounter)}`;

  async function signedInMemberCookie(): Promise<string> {
    const { email } = await createUserWithPassword(connection, "MEMBER");
    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("X-Forwarded-For", newAddress())
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .send({ email, password: TEST_PASSWORD });
    return String(response.headers["set-cookie"]).split(";")[0] ?? "";
  }

  function deleteAccount(address: string, cookie: string | null, password = "wrong password") {
    const call = request(app)
      .delete("/api/v1/account")
      .set("X-Forwarded-For", address)
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json");
    return (cookie ? call.set("Cookie", cookie) : call).send({ password });
  }

  function expectRateLimited(response: Response): void {
    expect(response.status).toBe(429);
    expect(Number(response.headers["retry-after"])).toBeGreaterThanOrEqual(1);
    expect(Number(response.headers["retry-after"])).toBeLessThanOrEqual(15 * 60);
    expect(response.body).toEqual({
      error: { code: "RATE_LIMITED", message: expect.any(String), details: {} },
    });
  }

  it("lets a request under the limit reach the deletion", async () => {
    const cookie = await signedInMemberCookie();
    const address = newAddress();

    const wrongPassword = await deleteAccount(address, cookie);
    const rightPassword = await deleteAccount(address, cookie, TEST_PASSWORD);

    expect(wrongPassword.body.error.code).toBe("WRONG_PASSWORD");
    expect(rightPassword.status).toBe(204);
  });

  it("refuses the third attempt from one address, across accounts", async () => {
    const address = newAddress();

    const first = await deleteAccount(address, await signedInMemberCookie());
    const second = await deleteAccount(address, await signedInMemberCookie());
    const third = await deleteAccount(address, await signedInMemberCookie());

    expect([first.status, second.status]).toEqual([403, 403]);
    expectRateLimited(third);
  });

  it("refuses the third attempt on one account from two addresses", async () => {
    const cookie = await signedInMemberCookie();
    const firstAddress = newAddress();

    await deleteAccount(firstAddress, cookie);
    await deleteAccount(firstAddress, cookie);

    expectRateLimited(await deleteAccount(newAddress(), cookie));
  });

  it("does not limit another account once one account is limited", async () => {
    const limitedCookie = await signedInMemberCookie();
    await deleteAccount(newAddress(), limitedCookie);
    await deleteAccount(newAddress(), limitedCookie);
    expectRateLimited(await deleteAccount(newAddress(), limitedCookie));

    const otherAccount = await deleteAccount(newAddress(), await signedInMemberCookie());

    expect(otherAccount.status).toBe(403);
  });

  it("answers 401 to anonymous calls without counting them", async () => {
    const address = newAddress();
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 3; attempt += 1) {
      statuses.push((await deleteAccount(address, null)).status);
    }

    const signedIn = await deleteAccount(address, await signedInMemberCookie());

    expect(statuses).toEqual([401, 401, 401]);
    expect(signedIn.status).toBe(403);
  });
});
