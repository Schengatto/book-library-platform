import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../../support/create-test-app";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { TEST_APP_BASE_URL, loginAs, loginWithEmail } from "../../../support/login-as";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("hold routes", () => {
  let database: TestDatabase;
  let connection: Connection;
  let app: ReturnType<typeof createTestApp>;

  const postHold = (referenceId: string, cookie?: string) => {
    const call = request(app)
      .post(`/api/v1/references/${referenceId}/holds`)
      .set("Origin", TEST_APP_BASE_URL)
      .set("Content-Type", "application/json");
    return cookie === undefined ? call : call.set("Cookie", cookie);
  };

  const loginFundedMember = async (): Promise<string> => {
    const email = `member-${randomUUID()}@library.test`;
    await createMemberFixture(connection, { email, loginable: true });
    return loginWithEmail(app, email);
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
      paymentWebhookSecret: "test-webhook-secret",
    });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("answers 401 without a session cookie", async () => {
    const response = await postHold(await createReferenceFixture(connection));

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("answers 403 FORBIDDEN to a librarian", async () => {
    const response = await postHold(await createReferenceFixture(connection), await loginAs(app, connection, "LIBRARIAN"));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("answers 400 VALIDATION_ERROR when the body has a field", async () => {
    const response = await postHold(await createReferenceFixture(connection), await loginFundedMember()).send({ memberId: "x" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 201 with the hold for an empty JSON body", async () => {
    const referenceId = await createReferenceFixture(connection, { title: "Dune", author: "Frank Herbert" });

    const response = await postHold(referenceId, await loginFundedMember()).send({});

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      referenceId,
      title: "Dune",
      author: "Frank Herbert",
      status: "HELD",
      source: "ONLINE",
      holdExpiresAt: expect.any(String),
    });
  });

  it("answers 201 when the request has no body at all", async () => {
    const response = await postHold(await createReferenceFixture(connection), await loginFundedMember());

    expect(response.status).toBe(201);
  });

  it("answers 404 NOT_FOUND for an id that is not an ObjectId", async () => {
    const response = await postHold("not-an-id", await loginFundedMember());

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
