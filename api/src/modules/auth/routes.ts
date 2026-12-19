import { parse } from "cookie";
import { Router } from "express";
import { AppError } from "#src/shared/errors/app-error";
import { loginBodySchema, signUpBodySchema } from "./schemas";
import type { AuthService } from "./service";
import { sessionClearCookie, sessionCookie, sessionSetCookie } from "./session-cookie";

export function authRoutes(authService: AuthService, appBaseUrl: string): Router {
  const router = Router();
  const { name: cookieName } = sessionCookie(appBaseUrl);

  router.post("/signup", async (request, response) => {
    const { email, password } = signUpBodySchema.parse(request.body);
    const { token, user } = await authService.signUp(email, password);
    response.setHeader("Set-Cookie", sessionSetCookie(appBaseUrl, token));
    response.status(201).json(user);
  });

  router.post("/login", async (request, response) => {
    const { email, password } = loginBodySchema.parse(request.body);
    const { token, user } = await authService.login(email, password);
    response.setHeader("Set-Cookie", sessionSetCookie(appBaseUrl, token));
    response.status(200).json(user);
  });

  router.post("/logout", async (request, response) => {
    const token = parse(request.headers.cookie ?? "")[cookieName];
    if (token) {
      await authService.logout(token);
    }
    response.setHeader("Set-Cookie", sessionClearCookie(appBaseUrl));
    response.status(204).end();
  });

  router.get("/me", (request, response) => {
    if (!request.currentUser) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    response.json(request.currentUser);
  });

  return router;
}
