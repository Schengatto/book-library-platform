import { sessionClearCookie } from "#src/modules/auth/session-cookie";
import type { AuthRateLimits } from "#src/shared/http/rate-limits";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { deleteAccountOperation } from "./operations";
import type { AccountsService } from "./service";

export function accountRoutes(
  accountsService: AccountsService,
  appBaseUrl: string,
  { perAddress, perAccount }: AuthRateLimits,
): RouteSet {
  const routes = createRouteSet();

  routes.route(
    deleteAccountOperation,
    async ({ body, currentUser }, _request, response) => {
      await accountsService.deleteAccount(currentUser.id, body.password);
      response.setHeader("Set-Cookie", sessionClearCookie(appBaseUrl));
      response.status(204).end();
    },
    { beforeParse: [perAddress.accountDeletion, perAccount.accountDeletion] },
  );

  return routes;
}
