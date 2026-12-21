import { z } from "zod";
import { normaliseIsbn } from "#src/modules/catalogue/isbn";
import { BORROWING_STATUSES } from "#src/modules/circulation/domain/borrowing-status";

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

export const memberBorrowingsQuerySchema = z.object({ cursor: z.string().min(1).max(600).optional() }).strict();

export const deskSearchQuerySchema = z.union([
  z.object({ email: emailQuery }).strict(),
  z.object({ isbn: isbnQuery }).strict(),
]);

export const historyQuerySchema = z
  .object({
    email: emailQuery.optional(),
    isbn: isbnQuery.optional(),
    status: z.enum(BORROWING_STATUSES).optional(),
    cursor: z.string().min(1).max(600).optional(),
  })
  .strict();
