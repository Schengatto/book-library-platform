import express, { Router } from "express";
import type { ConfirmPaymentCallback } from "#src/modules/wallet/application/confirm-payment";

const CALLBACK_BODY_LIMIT = "10kb";

export function createPaymentCallbackRoutes(confirmPaymentCallback: ConfirmPaymentCallback): Router {
  const router = Router();

  router.post("/", express.raw({ type: "application/json", limit: CALLBACK_BODY_LIMIT }), async (request, response) => {
    const rawBody: unknown = request.body;
    response.json(
      await confirmPaymentCallback({
        rawBody: Buffer.isBuffer(rawBody) ? rawBody : Buffer.alloc(0),
        timestamp: request.header("x-timestamp"),
        signature: request.header("x-signature"),
      }),
    );
  });

  return router;
}
