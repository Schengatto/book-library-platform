import { Router, type Request } from "express";
import type { PayWithMockProvider } from "#src/modules/wallet/application/mock-provider";
import { AppError } from "#src/shared/errors/app-error";
import { requireRole } from "#src/shared/http/require-role";
import { emptyBodySchema, mockPayParamsSchema } from "./schemas";

export function createMockProviderRoutes(payWithMockProvider: PayWithMockProvider): Router {
  const router = Router();

  router.post("/pay/:paymentId", requireRole("MEMBER"), async (request: Request<{ paymentId: string }>, response) => {
    if (!request.currentUser) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    emptyBodySchema.parse(request.body);
    const params = mockPayParamsSchema.safeParse(request.params);
    if (!params.success) {
      throw new AppError("NOT_FOUND", 404, "Payment not found");
    }
    response.json(await payWithMockProvider(request.currentUser.id, params.data.paymentId));
  });

  return router;
}
