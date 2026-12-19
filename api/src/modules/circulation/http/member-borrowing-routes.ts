import { Router, type Request } from "express";
import { z } from "zod";
import type { CancelHold } from "#src/modules/circulation/application/cancel-hold";
import type { ListMemberBorrowings } from "#src/modules/circulation/application/member-borrowings";
import { AppError } from "#src/shared/errors/app-error";
import { requireRole } from "#src/shared/http/require-role";

const cancelBodySchema = z.object({}).strict().default({});
const borrowingParamsSchema = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/i) }).strict();
const borrowingsQuerySchema = z.object({ cursor: z.string().min(1).max(600).optional() }).strict();

export interface MemberBorrowingRouteDependencies {
  listMemberBorrowings: ListMemberBorrowings;
  cancelHold: CancelHold;
}

function memberIdOf(request: Request): string {
  if (!request.currentUser) {
    throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
  }
  return request.currentUser.id;
}

export function createMemberBorrowingRoutes({ listMemberBorrowings, cancelHold }: MemberBorrowingRouteDependencies): Router {
  const router = Router();

  router.get("/me/borrowings", requireRole("MEMBER"), async (request, response) => {
    const { cursor } = borrowingsQuerySchema.parse(request.query);
    response.json(await listMemberBorrowings(memberIdOf(request), cursor));
  });

  router.post("/borrowings/:id/cancel", requireRole("MEMBER"), async (request: Request<{ id: string }>, response) => {
    cancelBodySchema.parse(request.body);
    const params = borrowingParamsSchema.safeParse(request.params);
    if (!params.success) {
      throw new AppError("NOT_FOUND", 404, "No active hold");
    }
    response.json(await cancelHold(memberIdOf(request), params.data.id));
  });

  return router;
}
