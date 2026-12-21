import { z } from "zod";

const paymentIdSchema = z.string().regex(/^pay_[0-9a-f]{24}$/);

export const confirmationBodySchema = z.strictObject({
  paymentId: paymentIdSchema,
  amountCents: z.number().int().positive(),
});

export type ConfirmationBody = z.infer<typeof confirmationBodySchema>;

function parseJsonOrUndefined(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString("utf8"));
  } catch {
    return undefined;
  }
}

export function parseConfirmationBody(rawBody: Buffer): ConfirmationBody {
  return confirmationBodySchema.parse(parseJsonOrUndefined(rawBody));
}

export function readablePaymentId(rawBody: Buffer): string | undefined {
  const body = parseJsonOrUndefined(rawBody);
  const candidate = paymentIdSchema.safeParse(typeof body === "object" && body !== null ? (body as Record<string, unknown>).paymentId : undefined);
  return candidate.success ? candidate.data : undefined;
}
