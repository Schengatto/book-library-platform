import express from "express";
import type { ConfirmPaymentCallback } from "#src/modules/wallet/application/confirm-payment";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import { confirmPaymentOperation } from "./wallet-operations";

const CALLBACK_BODY_LIMIT = "10kb";

export function createPaymentCallbackRoutes(confirmPaymentCallback: ConfirmPaymentCallback): RouteSet {
  const routes = createRouteSet();

  routes.route(
    confirmPaymentOperation,
    async (_input, request, response) => {
      const rawBody: unknown = request.body;
      response.json(
        await confirmPaymentCallback({
          rawBody: Buffer.isBuffer(rawBody) ? rawBody : Buffer.alloc(0),
          timestamp: request.header("x-timestamp"),
          signature: request.header("x-signature"),
        }),
      );
    },
    { beforeParse: [express.raw({ type: "application/json", limit: CALLBACK_BODY_LIMIT })] },
  );

  return routes;
}
