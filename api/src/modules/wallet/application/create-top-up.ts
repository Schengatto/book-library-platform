import { randomBytes } from "node:crypto";
import { Types, type Connection } from "mongoose";
import { z } from "zod";
import { createPaymentRepository } from "#src/modules/wallet/infrastructure/payment-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";

export interface CreateTopUpDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export const pendingTopUpSchema = z
  .strictObject({ paymentId: z.string(), amountCents: z.int(), status: z.literal("PENDING") })
  .meta({ id: "PendingTopUp" });

export type PendingTopUp = z.infer<typeof pendingTopUpSchema>;

export type CreateTopUp = (memberId: string, amountCents: number) => Promise<PendingTopUp>;

const PAYMENT_ID_RANDOM_BYTES = 12;

export function createCreateTopUp({ connection, businessClock }: CreateTopUpDependencies): CreateTopUp {
  const payments = createPaymentRepository(connection);

  return async (memberId, amountCents) => {
    const paymentId = `pay_${randomBytes(PAYMENT_ID_RANDOM_BYTES).toString("hex")}`;
    await payments.insertPending({
      paymentId,
      memberId: new Types.ObjectId(memberId),
      amountCents,
      status: "PENDING",
      createdAt: businessClock.now(),
      succeededAt: null,
    });
    return { paymentId, amountCents, status: "PENDING" };
  };
}
