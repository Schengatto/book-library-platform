import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { createLogger } from "#src/shared/logging/logger";

describe("GET /api/v1/health", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  it("answers 200 while Mongo answers the ping", async () => {
    const app = createTestApp({
      connection,
      logger: createLogger("silent"),
      businessClock: new FakeClock(new Date("2027-01-01T00:00:00Z")),
      realClock: systemRealClock,
      appBaseUrl: "http://localhost:8080",
      paymentWebhookSecret: "test-webhook-secret",
    });

    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("sends the helmet headers", async () => {
    const app = createTestApp({
      connection,
      logger: createLogger("silent"),
      businessClock: new FakeClock(new Date("2027-01-01T00:00:00Z")),
      realClock: systemRealClock,
      appBaseUrl: "http://localhost:8080",
      paymentWebhookSecret: "test-webhook-secret",
    });

    const response = await request(app).get("/api/v1/health");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("answers 503 once the connection is closed", async () => {
    const closedConnection = await connectMongo(replicaSet.getUri());
    const app = createTestApp({
      connection: closedConnection,
      logger: createLogger("silent"),
      businessClock: new FakeClock(new Date("2027-01-01T00:00:00Z")),
      realClock: systemRealClock,
      appBaseUrl: "http://localhost:8080",
      paymentWebhookSecret: "test-webhook-secret",
    });
    await closedConnection.close();

    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "unavailable" });
  });
});
