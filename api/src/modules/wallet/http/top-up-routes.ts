import { Router } from "express";
import type { CreateTopUp } from "#src/modules/wallet/application/create-top-up";
import { AppError } from "#src/shared/errors/app-error";
import { requireRole } from "#src/shared/http/require-role";
import { topUpBodySchema } from "./schemas";

export function createTopUpRoutes(createTopUp: CreateTopUp): Router {
  const router = Router();

  router.post("/top-ups", requireRole("MEMBER"), async (request, response) => {
    if (!request.currentUser) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    const { amountCents } = topUpBodySchema.parse(request.body);
    response.status(201).json(await createTopUp(request.currentUser.id, amountCents));
  });

  return router;
}
