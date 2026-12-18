import type { ErrorRequestHandler, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "#src/shared/errors/app-error";
import type { Logger } from "#src/shared/logging/logger";

interface ErrorBody {
  status: number;
  code: string;
  message: string;
  details: Record<string, unknown>;
}

interface ExposedClientError {
  expose: true;
  status: number;
  type?: unknown;
}

const clientErrorBodies = new Map<string, Omit<ErrorBody, "details">>([
  ["entity.parse.failed", { status: 400, code: "MALFORMED_JSON", message: "Request body is not valid JSON" }],
  ["entity.too.large", { status: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" }],
  ["charset.unsupported", { status: 415, code: "UNSUPPORTED_MEDIA_TYPE", message: "Unsupported media type" }],
  ["encoding.unsupported", { status: 415, code: "UNSUPPORTED_MEDIA_TYPE", message: "Unsupported media type" }],
]);

const badRequestBody = { status: 400, code: "BAD_REQUEST", message: "Bad request" };

function isExposedClientError(error: unknown): error is ExposedClientError {
  return (
    typeof error === "object" &&
    error !== null &&
    "expose" in error &&
    error.expose === true &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  );
}

function readErrorType(error: unknown): string | undefined {
  const type = isExposedClientError(error) ? error.type : undefined;
  return typeof type === "string" ? type : undefined;
}

function toClientErrorBody(error: ExposedClientError): ErrorBody {
  const known = typeof error.type === "string" ? clientErrorBodies.get(error.type) : undefined;
  return { ...(known ?? badRequestBody), details: {} };
}

function toErrorBody(error: unknown): ErrorBody {
  if (error instanceof AppError) {
    return { status: error.status, code: error.code, message: error.message, details: error.details };
  }
  if (error instanceof ZodError) {
    return { status: 400, code: "VALIDATION_ERROR", message: "Validation failed", details: { issues: error.issues } };
  }
  if (isExposedClientError(error)) {
    return toClientErrorBody(error);
  }
  return { status: 500, code: "INTERNAL_ERROR", message: "Internal server error", details: {} };
}

function sendError(response: Response, body: ErrorBody): void {
  response.status(body.status).json({ error: { code: body.code, message: body.message, details: body.details } });
}

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    const body = toErrorBody(error);
    if (body.status === 500) {
      logger.error({ err: error }, "Unhandled error");
    } else if (!(error instanceof AppError) && !(error instanceof ZodError)) {
      logger.warn({ status: body.status, code: body.code, errorType: readErrorType(error) }, "Client error");
    }
    sendError(response, body);
  };
}
