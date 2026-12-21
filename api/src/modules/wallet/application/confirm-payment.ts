import type { Connection } from "mongoose";
import { z } from "zod";
import { PAYMENT_OUTCOMES, type PaymentOutcome } from "#src/modules/wallet/domain/payment-outcome";
import type { BusinessClock, RealClock } from "#src/shared/clock/business-clock";
import { AppError } from "#src/shared/errors/app-error";
import type { Logger } from "#src/shared/logging/logger";
import { parseConfirmationBody, readablePaymentId, type ConfirmationBody } from "./confirmation-body";
import { verifyPaymentSignature } from "./payment-signature";
import { settlePayment, type Settlement } from "./settle-payment";

export interface ConfirmPaymentDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  realClock: RealClock;
  logger: Logger;
  paymentWebhookSecret: string;
}

export interface PaymentConfirmation {
  rawBody: Buffer;
  timestamp: string | undefined;
  signature: string | undefined;
}

export const paymentConfirmationOutcomeSchema = z
  .strictObject({ outcome: z.enum(PAYMENT_OUTCOMES) })
  .meta({ id: "PaymentConfirmationOutcome" });

export type ConfirmPaymentCallback = (
  confirmation: PaymentConfirmation,
) => Promise<z.infer<typeof paymentConfirmationOutcomeSchema>>;

function reportSettlement(logger: Logger, settlement: Settlement, { paymentId, amountCents }: ConfirmationBody): PaymentOutcome {
  if (settlement === "UNKNOWN") {
    logger.warn({ paymentId }, "Payment confirmation for an unknown payment");
    throw new AppError("NOT_FOUND", 404, "Payment not found");
  }
  if (settlement === "MISMATCH") {
    logger.warn({ paymentId, amountCents }, "Payment confirmation with another amount");
    throw new AppError("PAYMENT_MISMATCH", 409, "Payment amount does not match");
  }
  if (settlement === "REPEATED") {
    logger.info({ paymentId }, "PaymentConfirmationRepeated");
  }
  if (settlement === "ORPHANED") {
    logger.error({ paymentId, amountCents }, "Payment of a deleted account, manual refund needed");
  }
  return settlement;
}

export function createConfirmPaymentCallback(dependencies: ConfirmPaymentDependencies): ConfirmPaymentCallback {
  const { connection, businessClock, realClock, logger, paymentWebhookSecret } = dependencies;

  return async ({ rawBody, timestamp, signature }) => {
    const signed = verifyPaymentSignature({
      secret: paymentWebhookSecret,
      timestamp: timestamp ?? "",
      signature: signature ?? "",
      rawBody,
      nowSeconds: Math.floor(realClock.now().getTime() / 1000),
    });
    if (!signed) {
      logger.warn({ paymentId: readablePaymentId(rawBody) }, "Payment confirmation with a bad signature");
      throw new AppError("UNAUTHENTICATED", 401, "Payment signature is not valid");
    }
    const body = parseConfirmationBody(rawBody);
    const now = businessClock.now();
    const settlement = await connection.transaction((session) => settlePayment(connection, session, body, now));
    return { outcome: reportSettlement(logger, settlement, body) };
  };
}
