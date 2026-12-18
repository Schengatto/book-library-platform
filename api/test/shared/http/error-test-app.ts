import express from "express";
import { Writable } from "node:stream";
import pino from "pino";
import { z } from "zod";
import { AppError } from "../../../src/shared/errors/app-error";
import { errorHandler } from "../../../src/shared/http/error-handler";
import { notFoundHandler } from "../../../src/shared/http/not-found-handler";

function clientError(status: number, type: string | undefined, expose = true) {
  return Object.assign(new Error("internal detail of the parser"), { status, type, expose });
}

export function createTestApp(logLines: string[] = []) {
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
