import type { RequestHandler } from "express";
import type { Role } from "#src/modules/auth/user-model";
import { AppError } from "#src/shared/errors/app-error";

export function requireRole(...allowedRoles: Role[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.currentUser) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    if (!allowedRoles.includes(request.currentUser.role)) {
      throw new AppError("FORBIDDEN", 403, "Not allowed");
    }
    next();
  };
}
