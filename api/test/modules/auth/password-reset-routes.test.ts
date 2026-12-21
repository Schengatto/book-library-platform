import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { PASSWORD_RESET_MODEL, type PasswordResetRecord } from "#src/modules/auth/password-reset-model";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { OUTBOX_MODEL, type OutboxRecord } from "#src/modules/notifications/outbox-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { createLogger } from "#src/shared/logging/logger";
import { TEST_APP_BASE_URL, TEST_PASSWORD, createUserWithPassword } from "../../support/login-as";
import { uniformRateLimits } from "../../support/rate-limits";

const NEW_PASSWORD = "a brand new password";
const START = new Date("2027-03-01T10:00:00Z");

describe("password reset routes", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;
  const businessClock = new FakeClock(START);
  const realClock = new FakeClock(START);

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
    app = createTestApp({
      connection,
      logger: createLogger("silent"),
      businessClock,
      realClock,
      appBaseUrl: TEST_APP_BASE_URL,
      paymentWebhookSecret: "test-webhook-secret",
      rateLimits: uniformRateLimits(100),
    });
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  beforeEach(() => {
    businessClock.set(START);
    realClock.set(START);
  });

  const post = (path: string, body: object) =>
    request(app).post(`/api/v1/auth/${path}`).set("Origin", TEST_APP_BASE_URL).set("Content-Type", "application/json").send(body);

  const requestReset = (email: string) => post("password-reset/request", { email });
  const confirmReset = (token: string, password: string) => post("password-reset/confirm", { token, password });
  const login = (email: string, password: string) => post("login", { email, password });

  const resetModel = () => connection.model<PasswordResetRecord>(PASSWORD_RESET_MODEL);
  const outboxModel = () => connection.model<OutboxRecord>(OUTBOX_MODEL);
  const resetRowsOf = (userId: string) => resetModel().find({ userId }).lean();
  const outboxRowsOf = (userId: string) => outboxModel().find({ userId }).sort({ _id: 1 }).lean();

  async function requestAndReadToken(userId: string, email: string): Promise<string> {
    await requestReset(email);
    const rows = await outboxRowsOf(userId);
    const { resetUrl } = rows.at(-1)?.data as { resetUrl: string };
    return resetUrl.split("#token=")[1] ?? "";
  }

  it.each(["MEMBER", "LIBRARIAN"] as const)("accepts a reset request for a %s and queues the email", async (role) => {
    const { id, email } = await createUserWithPassword(connection, role);

    const response = await requestReset(email.toUpperCase()).set("Host", "evil.example");

    expect(response.status).toBe(202);
    expect(response.body).toEqual({});
    const resets = await resetRowsOf(id);
    const outbox = await outboxRowsOf(id);
    expect(resets).toHaveLength(1);
    expect(resets[0]?.expiresAt).toEqual(new Date(START.getTime() + 3_600_000));
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      eventKey: `password-reset:${resets[0]?._id.toString() ?? ""}`,
      event: "PasswordResetRequested",
      template: "password-reset",
      to: email,
      status: "PENDING",
    });
    expect((outbox[0]?.data as { resetUrl: string }).resetUrl).toMatch(
      new RegExp(`^${TEST_APP_BASE_URL}/reset-password#token=[\\w-]{43}$`),
    );
  });

  it("answers an unknown email with the same 202 and writes nothing", async () => {
    const outboxBefore = await outboxModel().countDocuments();
    const resetsBefore = await resetModel().countDocuments();

    const response = await requestReset("nobody@library.test");

    expect(response.status).toBe(202);
    expect(response.body).toEqual({});
    expect(await outboxModel().countDocuments()).toBe(outboxBefore);
    expect(await resetModel().countDocuments()).toBe(resetsBefore);
  });

  it("answers 202 for every concurrent request of the same email and keeps one link", async () => {
    const { id, email } = await createUserWithPassword(connection, "MEMBER");

    const responses = await Promise.all([requestReset(email), requestReset(email), requestReset(email)]);

    expect(responses.map((response) => response.status)).toEqual([202, 202, 202]);
    expect(await resetRowsOf(id)).toHaveLength(1);
  });

  it("invalidates the previous link when a new one is requested", async () => {
    const { id, email } = await createUserWithPassword(connection, "MEMBER");
    const firstToken = await requestAndReadToken(id, email);

    const secondToken = await requestAndReadToken(id, email);

    expect(await resetRowsOf(id)).toHaveLength(1);
    const first = await confirmReset(firstToken, NEW_PASSWORD);
    expect(first.status).toBe(409);
    expect(first.body.error.code).toBe("RESET_LINK_INVALID");
    expect((await confirmReset(secondToken, NEW_PASSWORD)).status).toBe(204);
  });

  it("sets the new password, ends every session and burns the link", async () => {
    const { id, email } = await createUserWithPassword(connection, "MEMBER");
    const loggedIn = await login(email, TEST_PASSWORD);
    const cookie = String(loggedIn.headers["set-cookie"]).split(";")[0] ?? "";
    const token = await requestAndReadToken(id, email);
    businessClock.advance({ days: 30 });

    const confirmed = await confirmReset(token, NEW_PASSWORD);

    expect(confirmed.status).toBe(204);
    expect((await login(email, TEST_PASSWORD)).status).toBe(401);
    expect((await login(email, NEW_PASSWORD)).status).toBe(200);
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).status).toBe(401);
    const again = await confirmReset(token, "another new password");
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("RESET_LINK_INVALID");
  });

  it("rejects a link used 61 minutes later on the real clock", async () => {
    const { id, email } = await createUserWithPassword(connection, "MEMBER");
    const token = await requestAndReadToken(id, email);
    realClock.set(new Date(START.getTime() + 61 * 60_000));

    const response = await confirmReset(token, NEW_PASSWORD);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("RESET_LINK_INVALID");
    expect((await login(email, TEST_PASSWORD)).status).toBe(200);
  });

  it("rejects the link of a user deleted after the request and leaves the link unused", async () => {
    const { id, email } = await createUserWithPassword(connection, "MEMBER");
    const token = await requestAndReadToken(id, email);
    await connection.model<UserRecord>(USER_MODEL).updateOne({ _id: id }, { $set: { deletedAt: START } });

    const response = await confirmReset(token, NEW_PASSWORD);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("RESET_LINK_INVALID");
    expect((await resetRowsOf(id))[0]?.usedAt).toBeNull();
  });

  it("rejects a password shorter than 10 characters", async () => {
    const { id, email } = await createUserWithPassword(connection, "MEMBER");
    const token = await requestAndReadToken(id, email);

    const response = await confirmReset(token, "012345678");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a token that is not shaped like a session token", async () => {
    const response = await confirmReset("short", NEW_PASSWORD);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
