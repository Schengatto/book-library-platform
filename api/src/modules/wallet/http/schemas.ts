import { z } from "zod";
import {
  HEX_SHA256_PATTERN,
  SIGNATURE_WINDOW_SECONDS,
  UNIX_SECONDS_PATTERN,
} from "#src/modules/wallet/application/payment-signature";

export const TOP_UP_MIN_CENTS = 100;
export const TOP_UP_MAX_CENTS = 50_000;

export const topUpBodySchema = z
  .object({ amountCents: z.number().int().min(TOP_UP_MIN_CENTS).max(TOP_UP_MAX_CENTS) })
  .strict();

export const mockPayParamsSchema = z.object({ paymentId: z.string().regex(/^pay_[0-9a-f]{24}$/) }).strict();

export const walletQuerySchema = z
  .object({
    cursor: z.string().optional(),
    lateFeesOf: z.string().regex(/^[0-9a-f]{24}$/).optional(),
  })
  .strict();

export const paymentCallbackHeadersSchema = z.object({
  "X-Timestamp": z
    .string()
    .regex(UNIX_SECONDS_PATTERN)
    .meta({
      description: `Unix seconds when the provider signed the body, accepted within ${String(SIGNATURE_WINDOW_SECONDS)} seconds of the server time`,
    }),
  "X-Signature": z
    .string()
    .regex(HEX_SHA256_PATTERN)
    .meta({ description: "Hex HMAC-SHA256 of the X-Timestamp value, a dot and the raw body, keyed with the webhook secret" }),
});
