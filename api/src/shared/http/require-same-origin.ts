import type { RequestHandler } from "express";
import { AppError } from "#src/shared/errors/app-error";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function requireSameOrigin(appBaseUrl: string): RequestHandler {
  const allowedOrigin = new URL(appBaseUrl).origin;
  return (request, _response, next) => {
    if (SAFE_METHODS.has(request.method) || request.headers.origin === allowedOrigin) {
      next();
      return;
    }
    throw new AppError("FORBIDDEN", 403, "Origin not allowed");
  };
}
