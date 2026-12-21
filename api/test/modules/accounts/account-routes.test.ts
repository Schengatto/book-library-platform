import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { createUserWithPassword, TEST_APP_BASE_URL, TEST_PASSWORD } from "../../support/login-as";

describe("account deletion route", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;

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
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  function login(email: string, password: string) {
    return request(app)
      .post("/api/v1/auth/login")
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .send({ email, password });
  }

  async function signedInUser(role: "MEMBER" | "LIBRARIAN") {
    const { email } = await createUserWithPassword(connection, role);
    const response = await login(email, TEST_PASSWORD);
    return { email, cookie: String(response.headers["set-cookie"]).split(";")[0] ?? "" };
  }

  function deleteAccount(cookie: string | null, body: unknown) {
    const call = request(app)
      .delete("/api/v1/account")
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json");
    return (cookie ? call.set("Cookie", cookie) : call).send(body as object);
  }

  it("deletes the account, clears the cookie and ends the session", async () => {
    const { email, cookie } = await signedInUser("MEMBER");

    const response = await deleteAccount(cookie, { password: TEST_PASSWORD });

    expect(response.status).toBe(204);
    expect(String(response.headers["set-cookie"])).toMatch(/^sid=;.*Max-Age=0/);
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).status).toBe(401);
    expect((await login(email, TEST_PASSWORD)).status).toBe(401);
  });

  it("refuses a wrong password and keeps the session", async () => {
    const { cookie } = await signedInUser("MEMBER");

    const response = await deleteAccount(cookie, { password: "not the password" });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("WRONG_PASSWORD");
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).status).toBe(200);
  });

  it("rejects an unknown field in the body", async () => {
    const { cookie } = await signedInUser("MEMBER");

    const response = await deleteAccount(cookie, { password: TEST_PASSWORD, extra: true });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("refuses a librarian", async () => {
    const { cookie } = await signedInUser("LIBRARIAN");

    const response = await deleteAccount(cookie, { password: TEST_PASSWORD });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("refuses a request without a session", async () => {
    const response = await deleteAccount(null, { password: TEST_PASSWORD });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("answers 404 on an unknown path under /account, with or without a session", async () => {
    const { cookie } = await signedInUser("MEMBER");

    const anonymous = await request(app).get("/api/v1/account/settings");
    const signedIn = await request(app).get("/api/v1/account/settings").set("Cookie", cookie);

    for (const response of [anonymous, signedIn]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("NOT_FOUND");
    }
  });
});
