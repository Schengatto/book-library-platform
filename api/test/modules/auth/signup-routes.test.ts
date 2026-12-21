import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { TEST_APP_BASE_URL } from "../../support/login-as";

describe("sign-up route", () => {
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

  const signUp = (body: object) =>
    request(app).post("/api/v1/auth/signup").set("Origin", TEST_APP_BASE_URL).set("Content-Type", "application/json").send(body);

  it("creates a member, starts a session and normalises the email", async () => {
    const response = await signUp({ email: " Anna@Example.COM ", password: "0123456789" });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(String),
      email: "anna@example.com",
      role: "MEMBER",
      balanceCents: 0,
      commitments: 0,
    });
    const cookie = String(response.headers["set-cookie"]).split(";")[0] ?? "";
    expect(cookie).toMatch(/^sid=/);
    const me = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
    expect(me.body).toEqual(response.body);
  });

  it("lets the new member log in with the chosen password", async () => {
    await signUp({ email: "carla@example.com", password: "0123456789" });

    const login = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json")
      .send({ email: "carla@example.com", password: "0123456789" });

    expect(login.status).toBe(200);
  });

  it("rejects a password shorter than 10 characters", async () => {
    const response = await signUp({ email: "short@example.com", password: "012345678" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects an email already taken, whatever its case", async () => {
    await signUp({ email: "bob@example.com", password: "0123456789" });

    const response = await signUp({ email: "BOB@example.com", password: "0123456789" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_TAKEN");
    expect(response.body.error.details).toEqual({ field: "email" });
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects an unknown key in the body", async () => {
    const response = await signUp({ email: "carl@example.com", password: "0123456789", role: "LIBRARIAN" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a request without Origin header", async () => {
    const response = await request(app)
      .post("/api/v1/auth/signup")
      .set("Content-Type", "application/json")
      .send({ email: "dora@example.com", password: "0123456789" });

    expect(response.status).toBe(403);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });
});
