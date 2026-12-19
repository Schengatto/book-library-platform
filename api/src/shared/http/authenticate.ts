import { parse } from "cookie";
import type { RequestHandler } from "express";
import type { CurrentUser } from "./current-user";

export function authenticate(
  resolveSession: (token: string) => Promise<CurrentUser | null>,
  cookieName: string,
): RequestHandler {
  return async (request, _response, next) => {
    const token = parse(request.headers.cookie ?? "")[cookieName];
    if (!token) {
      next();
      return;
    }
    const user = await resolveSession(token);
    if (user) {
      request.currentUser = user;
    }
    next();
  };
}
