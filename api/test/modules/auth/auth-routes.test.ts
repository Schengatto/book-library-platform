import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { createLogger } from "#src/shared/logging/logger";
import { TEST_APP_BASE_URL, TEST_PASSWORD, createUserWithPassword, loginAs } from "../../support/login-as";

describe("auth routes", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  let email: string;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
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

  beforeEach(async () => {
    ({ email } = await createUserWithPassword(connection, "MEMBER"));
  });

  const login = (body: object) => request(app).post("/api/v1/auth/login").set("Origin", TEST_APP_BASE_URL).set("Content-Type", "application/json").send(body);

  it("logs in and sets an HttpOnly, SameSite=Lax cookie on the whole site", async () => {
    const response = await login({ email, password: TEST_PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: expect.any(String),
      email,
      role: "MEMBER",
      balanceCents: 0,
      commitments: 0,
    });
    const setCookie = String(response.headers["set-cookie"]);
    expect(setCookie).toMatch(/^sid=[\w-]{43};/);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");
  });

  it("logs in with an uppercase email", async () => {
    const response = await login({ email: email.toUpperCase(), password: TEST_PASSWORD });

    expect(response.status).toBe(200);
  });

  it("answers wrong password and unknown email with the same 401", async () => {
    const wrongPassword = await login({ email, password: "wrong" });
    const unknownEmail = await login({ email: "nobody@library.test", password: "wrong" });

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(wrongPassword.headers["set-cookie"]).toBeUndefined();
  });

  it("counts failed logins per account on the normalized email", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await login({ email: "A@x.com", password: "wrong" });
    }

    const response = await login({ email: "a@x.com", password: "wrong" });

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe("RATE_LIMITED");
  });

  it("rejects an extra field in the login body", async () => {
    const response = await login({ email, password: TEST_PASSWORD, role: "LIBRARIAN" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers /auth/me with the current user and 401 without a cookie", async () => {
    const loggedIn = await login({ email, password: TEST_PASSWORD });
    const cookie = String(loggedIn.headers["set-cookie"]).split(";")[0] ?? "";

    const me = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);
    const anonymous = await request(app).get("/api/v1/auth/me");

    expect(me.status).toBe(200);
    expect(me.body).toEqual(loggedIn.body);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("answers 401 for a cookie with an unknown token", async () => {
    const response = await request(app).get("/api/v1/auth/me").set("Cookie", "sid=not-a-session");

    expect(response.status).toBe(401);
  });

  it("logs out with 204, clears the cookie and invalidates the old one", async () => {
    const loggedIn = await login({ email, password: TEST_PASSWORD });
    const cookie = String(loggedIn.headers["set-cookie"]).split(";")[0] ?? "";

    const loggedOut = await request(app).post("/api/v1/auth/logout")
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .set("Cookie", cookie);
    const afterwards = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);

    expect(loggedOut.status).toBe(204);
    expect(String(loggedOut.headers["set-cookie"])).toContain("Max-Age=0");
    expect(afterwards.status).toBe(401);
  });

  it("answers 400 on a logout with a non-empty body and keeps the session", async () => {
    const loggedIn = await login({ email, password: TEST_PASSWORD });
    const cookie = String(loggedIn.headers["set-cookie"]).split(";")[0] ?? "";

    const loggedOut = await request(app).post("/api/v1/auth/logout")
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .set("Cookie", cookie)
      .send({ everywhere: true });
    const afterwards = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);

    expect(loggedOut.status).toBe(400);
    expect(loggedOut.body.error.code).toBe("VALIDATION_ERROR");
    expect(afterwards.status).toBe(200);
  });

  it("gives tests a cookie for a role through loginAs", async () => {
    const cookie = await loginAs(app, connection, "LIBRARIAN");

    const me = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);

    expect(me.body.role).toBe("LIBRARIAN");
  });

  it("rejects a POST without Origin or with another origin", async () => {
    const withoutOrigin = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "application/json")
      .send({ email, password: TEST_PASSWORD });
    const otherOrigin = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://evil.example")
      .set("Content-Type", "application/json")
      .send({ email, password: TEST_PASSWORD });

    for (const response of [withoutOrigin, otherOrigin]) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
      expect(response.headers["set-cookie"]).toBeUndefined();
    }
  });
});
