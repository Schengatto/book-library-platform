import { Router, type Request } from "express";
import { z } from "zod";
import type { PlaceHold } from "#src/modules/circulation/application/place-hold";
import { AppError } from "#src/shared/errors/app-error";
import { requireRole } from "#src/shared/http/require-role";

const placeHoldBodySchema = z.object({}).strict().default({});

export function createHoldRoutes(placeHold: PlaceHold): Router {
  const router = Router();

  router.post("/:id/holds", requireRole("MEMBER"), async (request: Request<{ id: string }>, response) => {
    if (!request.currentUser) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    placeHoldBodySchema.parse(request.body);
    response.status(201).json(await placeHold(request.currentUser.id, request.params.id));
  });

  return router;
}
