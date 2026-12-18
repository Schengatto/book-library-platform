import type { Connection } from "mongoose";
import pino from "pino";
import request from "supertest";
import { createApp } from "../src/app";
import { FakeClock } from "../src/shared/clock/fake-clock";

function createTestApp() {
  return createApp({
    connection: {} as Connection,
    logger: pino({ level: "silent" }),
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

  it("answers 415 for an unsupported charset", async () => {
    const response = await request(createTestApp())
      .post("/api/v1/anything")
      .set("Content-Type", "application/json; charset=iso-8859-1")
      .send("{}");

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });
});
