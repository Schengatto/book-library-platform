import express from "express";
import { Writable } from "node:stream";
import pino from "pino";
import request from "supertest";
import { z } from "zod";
import { AppError } from "../../../src/shared/errors/app-error";
import { errorHandler } from "../../../src/shared/http/error-handler";
import { notFoundHandler } from "../../../src/shared/http/not-found-handler";

function clientError(status: number, type: string | undefined, expose = true) {
  return Object.assign(new Error("internal detail of the parser"), { status, type, expose });
}

function createTestApp(logLines: string[] = []) {
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      logLines.push(String(chunk));
      callback();
    },
  });
  const logger = pino({ level: "warn" }, sink);
  const app = express();
  app.use(express.json());
  app.get("/app-error", () => {
    throw new AppError("NO_COPY_AVAILABLE", 409, "No copy");
  });
  app.get("/app-error-details", () => {
    throw new AppError("LIMIT_REACHED", 422, "Limit", { limit: 3 });
  });
  app.get("/validation", () => {
    z.object({ a: z.string() }).strict().parse({ b: 1 });
  });
  app.post("/echo", (_request, response) => {
    response.json({ ok: true });
  });
  app.get("/crash", () => {
    throw new Error("secret db password");
  });
  app.get("/async-crash", async () => {
    throw new AppError("ALREADY_WAITING", 409, "Already waiting");
  });
  app.get("/too-large", () => {
    throw clientError(413, "entity.too.large");
  });
  app.get("/charset", () => {
    throw clientError(415, "charset.unsupported");
  });
  app.get("/encoding", () => {
    throw clientError(415, "encoding.unsupported");
  });
  app.get("/other-client-error", () => {
    throw clientError(431, undefined);
  });
  app.get("/hidden-client-error", () => {
    throw clientError(400, "entity.parse.failed", false);
  });
  app.get("/inherited-type", () => {
    throw clientError(400, "constructor");
  });
  app.get("/server-error-exposed", () => {
    throw clientError(503, undefined);
  });
  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}

describe("error handler", () => {
  it("maps an AppError to its status and the envelope", async () => {
    const response = await request(createTestApp()).get("/app-error");

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: { code: "NO_COPY_AVAILABLE", message: "No copy", details: {} } });
  });

  it("returns the details of an AppError", async () => {
    const response = await request(createTestApp()).get("/app-error-details");

    expect(response.status).toBe(422);
    expect(response.body.error.details).toEqual({ limit: 3 });
  });

  it("maps a Zod failure to VALIDATION_ERROR with issues", async () => {
    const response = await request(createTestApp()).get("/validation");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details.issues.length).toBeGreaterThan(0);
  });

  it("maps a malformed JSON body to MALFORMED_JSON as JSON", async () => {
    const response = await request(createTestApp())
      .post("/echo")
      .set("Content-Type", "application/json")
      .send("{bad");

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toMatch(/application\/json/);
    expect(response.body.error.code).toBe("MALFORMED_JSON");
  });

  it("hides an unknown exception behind INTERNAL_ERROR", async () => {
    const response = await request(createTestApp()).get("/crash");

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_ERROR");
    expect(response.text).not.toContain("secret");
    expect(response.text).not.toMatch(/at .+\(/);
  });

  it("logs the real error on the server", async () => {
    const logLines: string[] = [];

    await request(createTestApp(logLines)).get("/crash");

    expect(logLines.join("")).toContain("secret db password");
  });

  it("does not log an expected AppError as an error", async () => {
    const logLines: string[] = [];

    await request(createTestApp(logLines)).get("/app-error");

    expect(logLines).toEqual([]);
  });

  it("answers 404 NOT_FOUND for an unknown route", async () => {
    const response = await request(createTestApp()).get("/nope");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("maps a rejected async handler the same way", async () => {
    const response = await request(createTestApp()).get("/async-crash");

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("ALREADY_WAITING");
  });

  it("maps an exposed 413 to PAYLOAD_TOO_LARGE", async () => {
    const response = await request(createTestApp()).get("/too-large");

    expect(response.status).toBe(413);
    expect(response.body.error).toEqual({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large", details: {} });
  });

  it.each(["/charset", "/encoding"])("maps %s to 415 UNSUPPORTED_MEDIA_TYPE", async (path) => {
    const response = await request(createTestApp()).get(path);

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("maps any other exposed 4xx to 400 BAD_REQUEST without the original message", async () => {
    const response = await request(createTestApp()).get("/other-client-error");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
    expect(response.text).not.toContain("internal detail");
  });

  it("keeps a 4xx that is not exposed as INTERNAL_ERROR", async () => {
    const response = await request(createTestApp()).get("/hidden-client-error");

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_ERROR");
  });

  it("keeps an exposed 5xx as INTERNAL_ERROR", async () => {
    const response = await request(createTestApp()).get("/server-error-exposed");

    expect(response.status).toBe(500);
  });

  it("logs a client error at warn level", async () => {
    const logLines: string[] = [];

    await request(createTestApp(logLines)).get("/too-large");

    expect(JSON.parse(logLines.join("").trim()).level).toBe(40);
  });

  it("logs only the safe fields of a client error", async () => {
    const logLines: string[] = [];

    await request(createTestApp(logLines)).get("/too-large");

    const entry = JSON.parse(logLines.join("").trim());
    expect(entry).toMatchObject({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      errorType: "entity.too.large",
      msg: "Client error",
    });
    expect(entry.err).toBeUndefined();
    expect(logLines.join("")).not.toContain("internal detail of the parser");
  });

  it("does not resolve an inherited property name as a known client error type", async () => {
    const response = await request(createTestApp()).get("/inherited-type");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
  });
});
