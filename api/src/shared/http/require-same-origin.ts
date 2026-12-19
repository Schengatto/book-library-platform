import type { RequestHandler } from "express";
import { AppError } from "#src/shared/errors/app-error";

// Methods that change nothing, so they skip the origin and Content-Type checks.
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function declaresJson(contentType: string | undefined): boolean {
  return contentType?.split(";")[0]?.trim().toLowerCase() === "application/json";
}

export function requireSameOrigin(appBaseUrl: string): RequestHandler {
  const allowedOrigin = new URL(appBaseUrl).origin;
  return (request, _response, next) => {
    if (SAFE_METHODS.has(request.method)) {
      next();
      return;
    }
    if (request.headers.origin !== allowedOrigin) {
      throw new AppError("FORBIDDEN", 403, "Origin not allowed");
    }
    if (!declaresJson(request.headers["content-type"])) {
      throw new AppError("UNSUPPORTED_MEDIA_TYPE", 415, "Content-Type must be application/json");
    }
    next();
  };
}
