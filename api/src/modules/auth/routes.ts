import { parse } from "cookie";
import type { AuthRateLimits } from "#src/shared/http/rate-limits";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import {
  currentUserOperation,
  loginOperation,
  logoutOperation,
  passwordResetConfirmOperation,
  passwordResetRequestOperation,
  signUpOperation,
} from "./operations";
import type { PasswordResetService } from "./password-reset-service";
import type { AuthService } from "./service";
import { sessionClearCookie, sessionCookie, sessionSetCookie } from "./session-cookie";

export function authRoutes(
  authService: AuthService,
  passwordResetService: PasswordResetService,
  appBaseUrl: string,
  rateLimits: AuthRateLimits,
): RouteSet {
  const routes = createRouteSet();
  const { name: cookieName } = sessionCookie(appBaseUrl);
  const { perAddress, perAccount } = rateLimits;

  routes.route(
    signUpOperation,
    async ({ body }, _request, response) => {
      const { token, user } = await authService.signUp(body.email, body.password);
      response.setHeader("Set-Cookie", sessionSetCookie(appBaseUrl, token));
      response.status(201).json(user);
    },
    { beforeParse: [perAddress.signup] },
  );

  routes.route(
    loginOperation,
    async ({ body }, _request, response) => {
      const { token, user } = await authService.login(body.email, body.password);
      response.setHeader("Set-Cookie", sessionSetCookie(appBaseUrl, token));
      response.status(200).json(user);
    },
    { beforeParse: [perAddress.login], afterParse: [perAccount.login] },
  );

  routes.route(logoutOperation, async (_input, request, response) => {
    const token = parse(request.headers.cookie ?? "")[cookieName];
    if (token) {
      await authService.logout(token);
    }
    response.setHeader("Set-Cookie", sessionClearCookie(appBaseUrl));
    response.status(204).end();
  });

  routes.route(
    passwordResetRequestOperation,
    async ({ body }, _request, response) => {
      await passwordResetService.requestPasswordReset(body.email);
      response.status(202).json({});
    },
    { beforeParse: [perAddress.resetRequest], afterParse: [perAccount.resetRequest] },
  );

  routes.route(
    passwordResetConfirmOperation,
    async ({ body }, _request, response) => {
      await passwordResetService.confirmPasswordReset(body.token, body.password);
      response.status(204).end();
    },
    { beforeParse: [perAddress.resetConfirm] },
  );

  routes.route(currentUserOperation, ({ currentUser }, _request, response) => {
    response.json(currentUser);
  });

  return routes;
}
