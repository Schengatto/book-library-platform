import { z } from "zod";

export const TOP_UP_MIN_CENTS = 100;
export const TOP_UP_MAX_CENTS = 50_000;

export const topUpBodySchema = z
  .object({ amountCents: z.number().int().min(TOP_UP_MIN_CENTS).max(TOP_UP_MAX_CENTS) })
  .strict();

export const mockPayParamsSchema = z.object({ paymentId: z.string().regex(/^pay_[0-9a-f]{24}$/) }).strict();

export const walletQuerySchema = z
  .object({
    cursor: z.string().min(1).max(600).optional(),
    lateFeesOf: z.string().regex(/^[0-9a-f]{24}$/i).optional(),
  })
  .strict();

export const emptyBodySchema = z.object({}).strict().default({});
