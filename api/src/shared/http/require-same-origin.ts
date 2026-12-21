import type { Request, RequestHandler } from "express";
import { AppError } from "#src/shared/errors/app-error";

const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const JSON_MEDIA_TYPE = "application/json";

export interface MediaTypeException {
  method: string;
  path: string;
  mediaType: string;
}

function declaresMediaType(contentType: string | undefined, mediaType: string): boolean {
  return contentType?.split(";")[0]?.trim().toLowerCase() === mediaType;
}

function expectedMediaType(request: Request, exceptions: readonly MediaTypeException[]): string {
  const path = `${request.baseUrl}${request.path}`.replace(/\/+$/, "");
  const exception = exceptions.find((candidate) => candidate.method === request.method && candidate.path === path);
  return exception?.mediaType ?? JSON_MEDIA_TYPE;
}

export function requireSameOrigin(appBaseUrl: string, exceptions: readonly MediaTypeException[] = []): RequestHandler {
  const allowedOrigin = new URL(appBaseUrl).origin;
  return (request, _response, next) => {
    if (READ_ONLY_METHODS.has(request.method)) {
      next();
      return;
    }
    if (request.headers.origin !== allowedOrigin) {
      throw new AppError("FORBIDDEN", 403, "Origin not allowed");
    }
    const mediaType = expectedMediaType(request, exceptions);
    if (!declaresMediaType(request.headers["content-type"], mediaType)) {
      throw new AppError("UNSUPPORTED_MEDIA_TYPE", 415, `Content-Type must be ${mediaType}`);
    }
    next();
  };
}
