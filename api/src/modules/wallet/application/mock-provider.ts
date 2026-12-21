import { Types, type Connection } from "mongoose";
import { z } from "zod";
import { PAYMENT_OUTCOMES } from "#src/modules/wallet/domain/payment-outcome";
import { createPaymentRepository } from "#src/modules/wallet/infrastructure/payment-repository";
import type { RealClock } from "#src/shared/clock/business-clock";
import { AppError } from "#src/shared/errors/app-error";
import type { ConfirmPaymentCallback } from "./confirm-payment";
import { signPaymentConfirmation } from "./payment-signature";

export interface MockProviderDependencies {
  connection: Connection;
  realClock: RealClock;
  paymentWebhookSecret: string;
  confirmPaymentCallback: ConfirmPaymentCallback;
}

export const mockPaymentOutcomesSchema = z
  .strictObject({ outcomes: z.array(z.enum(PAYMENT_OUTCOMES)) })
  .meta({ id: "MockPaymentOutcomes" });

export type PayWithMockProvider = (
  memberId: string,
  paymentId: string,
) => Promise<z.infer<typeof mockPaymentOutcomesSchema>>;

export function createPayWithMockProvider(dependencies: MockProviderDependencies): PayWithMockProvider {
  const { connection, realClock, paymentWebhookSecret, confirmPaymentCallback } = dependencies;
  const payments = createPaymentRepository(connection);

  return async (memberId, paymentId) => {
    const payment = await payments.findPendingOfMember(new Types.ObjectId(memberId), paymentId);
    if (payment === null) {
      throw new AppError("NOT_FOUND", 404, "Payment not found");
    }
    const rawBody = Buffer.from(JSON.stringify({ paymentId, amountCents: payment.amountCents }));
    const timestamp = String(Math.floor(realClock.now().getTime() / 1000));
    const signature = signPaymentConfirmation(paymentWebhookSecret, timestamp, rawBody);

    const first = await confirmPaymentCallback({ rawBody, timestamp, signature });
    const second = await confirmPaymentCallback({ rawBody, timestamp, signature });
    return { outcomes: [first.outcome, second.outcome] };
  };
}
