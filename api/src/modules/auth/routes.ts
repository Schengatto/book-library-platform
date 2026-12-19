import { parse } from "cookie";
import { Router, type Request } from "express";
import { AppError } from "#src/shared/errors/app-error";
import { parseBody } from "#src/shared/http/parse-body";
import type { AuthRateLimits } from "#src/shared/http/rate-limits";
import type { PasswordResetService } from "./password-reset-service";
import {
  type LoginBody,
  loginBodySchema,
  type PasswordResetRequestBody,
  passwordResetConfirmBodySchema,
  passwordResetRequestBodySchema,
  signUpBodySchema,
} from "./schemas";
import type { AuthService } from "./service";
import { sessionClearCookie, sessionCookie, sessionSetCookie } from "./session-cookie";

type ParsedBodyRequest<Body> = Request<Record<string, string>, unknown, Body>;

export function authRoutes(
  authService: AuthService,
  passwordResetService: PasswordResetService,
  appBaseUrl: string,
  rateLimits: AuthRateLimits,
): Router {
  const router = Router();
  const { name: cookieName } = sessionCookie(appBaseUrl);
  const { perAddress, perAccount } = rateLimits;

  router.post("/signup", perAddress.signup, async (request, response) => {
    const { email, password } = signUpBodySchema.parse(request.body);
    const { token, user } = await authService.signUp(email, password);
    response.setHeader("Set-Cookie", sessionSetCookie(appBaseUrl, token));
    response.status(201).json(user);
  });

  router.post(
    "/login",
    perAddress.login,
    parseBody(loginBodySchema),
    perAccount.login,
    async (request: ParsedBodyRequest<LoginBody>, response) => {
      const { email, password } = request.body;
      const { token, user } = await authService.login(email, password);
      response.setHeader("Set-Cookie", sessionSetCookie(appBaseUrl, token));
      response.status(200).json(user);
    },
  );

  router.post("/logout", async (request, response) => {
    const token = parse(request.headers.cookie ?? "")[cookieName];
    if (token) {
      await authService.logout(token);
    }
    response.setHeader("Set-Cookie", sessionClearCookie(appBaseUrl));
    response.status(204).end();
  });

  router.post(
    "/password-reset/request",
    perAddress.resetRequest,
    parseBody(passwordResetRequestBodySchema),
    perAccount.resetRequest,
    async (request: ParsedBodyRequest<PasswordResetRequestBody>, response) => {
      await passwordResetService.requestPasswordReset(request.body.email);
      response.status(202).json({});
    },
  );

  router.post("/password-reset/confirm", perAddress.resetConfirm, async (request, response) => {
    const { token, password } = passwordResetConfirmBodySchema.parse(request.body);
    await passwordResetService.confirmPasswordReset(token, password);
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
