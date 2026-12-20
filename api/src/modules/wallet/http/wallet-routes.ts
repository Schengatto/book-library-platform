import { Router } from "express";
import type { WalletQuery } from "#src/modules/wallet/application/wallet-query";
import { AppError } from "#src/shared/errors/app-error";
import { requireRole } from "#src/shared/http/require-role";
import { walletQuerySchema } from "./schemas";

export function createWalletRoutes({ getWalletPage, getLateFeeRows }: WalletQuery): Router {
  const router = Router();

  router.get("/", requireRole("MEMBER"), async (request, response) => {
    if (!request.currentUser) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    const { cursor, lateFeesOf } = walletQuerySchema.parse(request.query);
    const memberId = request.currentUser.id;
    const body =
      lateFeesOf === undefined ? await getWalletPage(memberId, cursor) : await getLateFeeRows(memberId, lateFeesOf, cursor);
    response.set("Cache-Control", "no-store").json(body);
  });

  return router;
}
