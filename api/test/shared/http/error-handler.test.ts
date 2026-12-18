import express from "express";
import { Writable } from "node:stream";
import pino from "pino";
import request from "supertest";
import { z } from "zod";
import { AppError } from "../../../src/shared/errors/app-error";
import { errorHandler } from "../../../src/shared/http/error-handler";
import { notFoundHandler } from "../../../src/shared/http/not-found-handler";

function createTestApp(logLines: string[] = []) {
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      logLines.push(String(chunk));
      callback();
    },
  });
  const logger = pino({ level: "error" }, sink);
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
});
