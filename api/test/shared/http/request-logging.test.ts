import type { Connection } from "mongoose";
import { Writable } from "node:stream";
import pino from "pino";
import request from "supertest";
import { createApp } from "../../../src/app";
import { FakeClock } from "../../../src/shared/clock/fake-clock";

function createAppWithLogSink() {
  const requestLogLines: string[] = [];
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      requestLogLines.push(String(chunk));
      callback();
    },
  });
  const app = createApp({
    connection: {} as Connection,
    logger: pino({ level: "info" }, sink),
    businessClock: new FakeClock(new Date("2027-01-01T00:00:00Z")),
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
