import { confirmationBodySchema } from "#src/modules/wallet/application/confirmation-body";
import { paymentConfirmationOutcomeSchema } from "#src/modules/wallet/application/confirm-payment";
import { pendingTopUpSchema } from "#src/modules/wallet/application/create-top-up";
import { mockPaymentOutcomesSchema } from "#src/modules/wallet/application/mock-provider";
import { walletAnswerSchema } from "#src/modules/wallet/application/wallet-query";
import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { emptyBodySchema } from "#src/shared/http/route-set/shared-schemas";
import { mockPayParamsSchema, paymentCallbackHeadersSchema, topUpBodySchema, walletQuerySchema } from "./schemas";

export const getWalletOperation = defineOperation({
  method: "get",
  path: "/",
  summary: "Read my wallet",
  description:
    "Answers the balance and one page of wallet transactions through the cursor. With lateFeesOf, answers instead the late fee rows of that loan.",
  access: "member",
  query: walletQuerySchema,
  success: { status: 200, description: "The wallet page, or the late fee rows of one loan", schema: walletAnswerSchema },
  errorStatuses: [400, 404],
});

export const createTopUpOperation = defineOperation({
  method: "post",
  path: "/top-ups",
  summary: "Start a top-up",
  description: "Creates a pending payment of the amount, to be paid through the payment provider.",
  access: "member",
  body: topUpBodySchema,
  success: { status: 201, description: "The pending payment", schema: pendingTopUpSchema },
  errorStatuses: [400, 415],
});

export const payWithMockProviderOperation = defineOperation({
  method: "post",
  path: "/pay/:paymentId",
  summary: "Pay through the mock provider",
  description:
    "Plays the payment provider for a pending payment of the signed-in member: sends the signed confirmation twice and answers both outcomes.",
  access: "member",
  params: mockPayParamsSchema,
  notFoundMessage: "Payment not found",
  body: emptyBodySchema,
  success: { status: 200, description: "The outcomes of the two confirmations", schema: mockPaymentOutcomesSchema },
  errorStatuses: [400, 404, 415],
});

export const confirmPaymentOperation = defineOperation({
  method: "post",
  path: "/",
  summary: "Confirm a payment",
  description:
    "Called by the payment provider, not by the web app. The X-Signature header is checked on the raw body before the body is parsed. A repeated confirmation answers 200 with the outcome REPEATED.",
  access: "provider",
  rawBody: true,
  body: confirmationBodySchema,
  documentedHeaders: paymentCallbackHeadersSchema,
  success: { status: 200, description: "The outcome of the confirmation", schema: paymentConfirmationOutcomeSchema },
  errorStatuses: [400, 401, 404, 409, 413],
  businessCodes: ["PAYMENT_MISMATCH"],
});

export const walletManifest: ModuleManifest = {
  basePath: "/api/v1/me/wallet",
  operations: [getWalletOperation, createTopUpOperation],
};

export const mockProviderManifest: ModuleManifest = {
  basePath: "/api/v1/mock-provider",
  operations: [payWithMockProviderOperation],
};

export const paymentCallbackManifest: ModuleManifest = {
  basePath: "/api/v1/payments/callback",
  operations: [confirmPaymentOperation],
};
