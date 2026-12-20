import { Router } from "express";
import { requireRole } from "#src/shared/http/require-role";
import { advanceClockSchema } from "./schemas";
import type { DevClockService } from "./service";

export function createDevClockRouter(service: DevClockService): Router {
  const router = Router();
  router.use(requireRole("LIBRARIAN"));

  router.get("/clock", async (_request, response) => {
    response.json(await service.readClock());
  });

  router.post("/clock", async (request, response) => {
    response.json(await service.advanceClock(advanceClockSchema.parse(request.body)));
  });

  return router;
}
