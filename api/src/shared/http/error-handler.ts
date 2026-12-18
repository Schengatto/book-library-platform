import type { ErrorRequestHandler, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../errors/app-error";
import type { Logger } from "../logging/logger";

interface ErrorBody {
  status: number;
  code: string;
  message: string;
  details: Record<string, unknown>;
}

function isMalformedJson(error: unknown): boolean {
  return typeof error === "object" && error !== null && "type" in error && error.type === "entity.parse.failed";
}

function toErrorBody(error: unknown): ErrorBody {
  if (error instanceof AppError) {
    return { status: error.status, code: error.code, message: error.message, details: error.details };
  }
  if (error instanceof ZodError) {
    return { status: 400, code: "VALIDATION_ERROR", message: "Validation failed", details: { issues: error.issues } };
  }
  if (isMalformedJson(error)) {
    return { status: 400, code: "MALFORMED_JSON", message: "Request body is not valid JSON", details: {} };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "Internal server error", details: {} };
}

function sendError(response: Response, body: ErrorBody): void {
  response.status(body.status).json({ error: { code: body.code, message: body.message, details: body.details } });
}

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error, _request, response, next) => {
    if (response.headersSent) {
      return next(error);
    }
    const body = toErrorBody(error);
    if (body.status === 500) {
      logger.error({ err: error }, "Unhandled error");
    }
    sendError(response, body);
  };
}
