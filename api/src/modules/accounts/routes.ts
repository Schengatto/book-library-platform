import { Router } from "express";
import { sessionClearCookie } from "#src/modules/auth/session-cookie";
import { AppError } from "#src/shared/errors/app-error";
import type { AuthRateLimits } from "#src/shared/http/rate-limits";
import { requireRole } from "#src/shared/http/require-role";
import { deleteAccountBodySchema } from "./schemas";
import type { AccountsService } from "./service";

export function accountRoutes(
  accountsService: AccountsService,
  appBaseUrl: string,
  { perAddress, perAccount }: AuthRateLimits,
): Router {
  const router = Router();
  router.use(requireRole("MEMBER"));

  router.delete("/", perAddress.accountDeletion, perAccount.accountDeletion, async (request, response) => {
    if (!request.currentUser) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    const { password } = deleteAccountBodySchema.parse(request.body);
    await accountsService.deleteAccount(request.currentUser.id, password);
    response.setHeader("Set-Cookie", sessionClearCookie(appBaseUrl));
    response.status(204).end();
  });

  return router;
}
