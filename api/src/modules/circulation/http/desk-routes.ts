import { Router, type Request } from "express";
import { z } from "zod";
import type { BorrowingHistory } from "#src/modules/circulation/application/borrowing-history";
import type { ConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import type { DeskSearch } from "#src/modules/circulation/application/desk-search";
import type { RecordReturn } from "#src/modules/circulation/application/record-return";
import { BORROWING_STATUSES } from "#src/modules/circulation/domain/borrowing-status";
import { normaliseIsbn } from "#src/modules/catalogue/isbn";
import { AppError } from "#src/shared/errors/app-error";
import { requireRole } from "#src/shared/http/require-role";

const emptyBodySchema = z.object({}).strict().default({});
const borrowingParamsSchema = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/i) }).strict();

const emailQuery = z.string().trim().toLowerCase().min(1).max(254);
const isbnQuery = z
  .string()
  .max(32)
  .transform((raw, context) => {
    const isbn = normaliseIsbn(raw);
    if (isbn === null) {
      context.issues.push({ code: "custom", message: "Invalid ISBN", input: raw });
      return z.NEVER;
    }
    return isbn;
  });

const deskSearchQuerySchema = z.union([
  z.object({ email: emailQuery }).strict(),
  z.object({ isbn: isbnQuery }).strict(),
]);

const historyQuerySchema = z
  .object({
    email: emailQuery.optional(),
    isbn: isbnQuery.optional(),
    status: z.enum(BORROWING_STATUSES).optional(),
    cursor: z.string().min(1).max(600).optional(),
  })
  .strict();

export interface DeskRouteDependencies {
  deskSearch: DeskSearch;
  borrowingHistory: BorrowingHistory;
  confirmPickup: ConfirmPickup;
  recordReturn: RecordReturn;
}

function borrowingIdOf(request: Request<{ id: string }>, notFoundMessage: string): string {
  const params = borrowingParamsSchema.safeParse(request.params);
  if (!params.success) {
    throw new AppError("NOT_FOUND", 404, notFoundMessage);
  }
  return params.data.id;
}

export function createDeskRoutes({
  deskSearch,
  borrowingHistory,
  confirmPickup,
  recordReturn,
}: DeskRouteDependencies): Router {
  const router = Router();

  router.get("/desk/borrowings", requireRole("LIBRARIAN"), async (request, response) => {
    const result = await deskSearch(deskSearchQuerySchema.parse(request.query));
    response.set("Cache-Control", "no-store").json(result);
  });

  router.get("/borrowings", requireRole("LIBRARIAN"), async (request, response) => {
    const page = await borrowingHistory(historyQuerySchema.parse(request.query));
    response.set("Cache-Control", "no-store").json(page);
  });

  router.post("/borrowings/:id/pickup", requireRole("LIBRARIAN"), async (request: Request<{ id: string }>, response) => {
    emptyBodySchema.parse(request.body);
    response.json(await confirmPickup(borrowingIdOf(request, "No active hold")));
  });

  router.post("/borrowings/:id/return", requireRole("LIBRARIAN"), async (request: Request<{ id: string }>, response) => {
    emptyBodySchema.parse(request.body);
    response.json(await recordReturn(borrowingIdOf(request, "No active loan")));
  });

  return router;
}
