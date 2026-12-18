import type { Connection } from "mongoose";
import { Writable } from "node:stream";
import pino from "pino";
import request from "supertest";
import { createApp } from "../src/app";
import { FakeClock } from "../src/shared/clock/fake-clock";

function createTestApp(logLines: string[] = []) {
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      logLines.push(String(chunk));
      callback();
    },
  });
  return createApp({
    connection: {} as Connection,
    logger: pino({ level: "warn" }, sink),
    businessClock: new FakeClock(new Date("2027-01-01T00:00:00Z")),
  });
}

describe("createApp", () => {
  it("answers 413 with the envelope for a body over 100kb", async () => {
    const response = await request(createTestApp())
      .post("/api/v1/anything")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ text: "x".repeat(101 * 1024) }));

    expect(response.status).toBe(413);
    expect(response.headers["content-type"]).toMatch(/application\/json/);
    expect(response.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("answers 400 MALFORMED_JSON for a broken body", async () => {
    const response = await request(createTestApp())
      .post("/api/v1/anything")
      .set("Content-Type", "application/json")
      .send("{bad");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("MALFORMED_JSON");
  });

  it("keeps the content of a malformed body out of the logs", async () => {
    const logLines: string[] = [];
    const rawBody = '{"password":"hunter2",';

    const response = await request(createTestApp(logLines))
      .post("/api/v1/anything")
      .set("Content-Type", "application/json")
      .send(rawBody);

    const logOutput = logLines.join("");
    expect(response.status).toBe(400);
    expect(logOutput).toContain("Client error");
    expect(logOutput).not.toContain("hunter2");
    expect(logOutput).not.toContain(rawBody);
  });

  it("answers 415 for an unsupported charset", async () => {
    const response = await request(createTestApp())
      .post("/api/v1/anything")
      .set("Content-Type", "application/json; charset=iso-8859-1")
      .send("{}");

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });
});
