import { createConnection } from "mongoose";
import { Writable } from "node:stream";
import pino from "pino";
import request from "supertest";
import { createTestApp } from "../../support/create-test-app";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { FakeClock } from "#src/shared/clock/fake-clock";

function createAppWithLogSink() {
  const requestLogLines: string[] = [];
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      requestLogLines.push(String(chunk));
      callback();
    },
  });
  const app = createTestApp({
    connection: createConnection(),
    logger: pino({ level: "info" }, sink),
    businessClock: new FakeClock(new Date("2027-01-01T00:00:00Z")),
    realClock: systemRealClock,
    appBaseUrl: "http://localhost:8080",
    paymentWebhookSecret: "test-webhook-secret",
  });
  return { app, requestLogLines };
}

function countCompletedRequests(logLines: string[]): number {
  return logLines.filter((line) => line.includes("request completed")).length;
}

describe("request logging", () => {
  it("does not log completed health requests", async () => {
    const { app, requestLogLines } = createAppWithLogSink();

    await request(app).get("/api/v1/health");

    expect(countCompletedRequests(requestLogLines)).toBe(0);
  });

  it("logs completed requests for other routes", async () => {
    const { app, requestLogLines } = createAppWithLogSink();

    await request(app).get("/api/v1/unknown");

    expect(countCompletedRequests(requestLogLines)).toBe(1);
  });
});
