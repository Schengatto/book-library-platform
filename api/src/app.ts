import express, { type Express } from "express";
import helmet from "helmet";
import type { Connection } from "mongoose";
import { pinoHttp } from "pino-http";
import { accountRoutes } from "#src/modules/accounts/routes";
import { createAccountsService } from "#src/modules/accounts/service";
import { authRoutes } from "#src/modules/auth/routes";
import { createPasswordResetService } from "#src/modules/auth/password-reset-service";
import { createAuthService } from "#src/modules/auth/service";
import { sessionCookie } from "#src/modules/auth/session-cookie";
import { createCatalogueRouter } from "#src/modules/catalogue/routes";
import { createBorrowingHistory } from "#src/modules/circulation/application/borrowing-history";
import { createCancelHold } from "#src/modules/circulation/application/cancel-hold";
import { createConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import { createDeskSearch } from "#src/modules/circulation/application/desk-search";
import { createListMemberBorrowings } from "#src/modules/circulation/application/member-borrowings";
import { createJoinWaitlist } from "#src/modules/circulation/application/join-waitlist";
import { createLeaveWaitlist } from "#src/modules/circulation/application/leave-waitlist";
import { createReferenceWaitlist } from "#src/modules/circulation/application/reference-waitlist-adapter";
import { createPlaceHold } from "#src/modules/circulation/application/place-hold";
import { createRecordReturn } from "#src/modules/circulation/application/record-return";
import { createViewerStatusLookup } from "#src/modules/circulation/application/viewer-status";
import { createDeskRoutes } from "#src/modules/circulation/http/desk-routes";
import { createHoldRoutes } from "#src/modules/circulation/http/hold-routes";
import { createMemberBorrowingRoutes } from "#src/modules/circulation/http/member-borrowing-routes";
import { createWaitlistRoutes } from "#src/modules/circulation/http/waitlist-routes";
import { createDevClockRouter } from "#src/modules/dev/routes";
import { createDevClockService } from "#src/modules/dev/service";
import { createConfirmPaymentCallback } from "#src/modules/wallet/application/confirm-payment";
import { createCreateTopUp } from "#src/modules/wallet/application/create-top-up";
import { createPayWithMockProvider } from "#src/modules/wallet/application/mock-provider";
import { createWalletQuery } from "#src/modules/wallet/application/wallet-query";
import { createMockProviderRoutes } from "#src/modules/wallet/http/mock-provider-routes";
import { createPaymentCallbackRoutes } from "#src/modules/wallet/http/payment-callback-routes";
import { createTopUpRoutes } from "#src/modules/wallet/http/top-up-routes";
import { createWalletRoutes } from "#src/modules/wallet/http/wallet-routes";
import { createPrefixCatalogueSearch } from "#src/modules/catalogue/search/prefix-catalogue-search";
import type { BusinessClock, RealClock } from "#src/shared/clock/business-clock";
import { createClockOffsetRepository, type ClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { withClockOffsetPerCall } from "#src/shared/clock/with-clock-offset-per-call";
import { authenticate } from "#src/shared/http/authenticate";
import { readClockOffsetPerRequest } from "#src/shared/http/clock-offset-per-request";
import { errorHandler } from "#src/shared/http/error-handler";
import { healthRoutes } from "#src/shared/http/health-routes";
import { notFoundHandler } from "#src/shared/http/not-found-handler";
import { createAuthRateLimits, DEFAULT_RATE_LIMITS, type RateLimitSettings } from "#src/shared/http/rate-limits";
import { assignRequestId } from "#src/shared/http/request-id";
import { requireSameOrigin } from "#src/shared/http/require-same-origin";
import type { Logger } from "#src/shared/logging/logger";
import { omitQueryString } from "#src/shared/logging/omit-query-string";

export interface AppDependencies {
  connection: Connection;
  logger: Logger;
  businessClock: BusinessClock;
  realClock: RealClock;
  appBaseUrl: string;
  paymentWebhookSecret: string;
  trustProxyHops?: number;
  rateLimits?: RateLimitSettings;
  featureTimeTravel?: boolean;
  clockOffsetRepository?: ClockOffsetRepository;
}

export function createApp(dependencies: AppDependencies): Express {
  const {
    connection,
    logger,
    businessClock,
    realClock,
    appBaseUrl,
    paymentWebhookSecret,
    trustProxyHops = 1,
    rateLimits = DEFAULT_RATE_LIMITS,
    featureTimeTravel = false,
    clockOffsetRepository = createClockOffsetRepository(connection),
  } = dependencies;
  const clockOffsetPerRequest = readClockOffsetPerRequest(clockOffsetRepository);
  const confirmPaymentCallback = createConfirmPaymentCallback({
    connection,
    businessClock,
    realClock,
    logger,
    paymentWebhookSecret,
  });
  const authService = createAuthService({ connection, realClock });
  const passwordResetService = createPasswordResetService({ connection, realClock, appBaseUrl, logger });
  const app = express();
  app.set("trust proxy", trustProxyHops);
  app.use(helmet());
  app.use(
    pinoHttp({
      logger,
      genReqId: assignRequestId,
      serializers: { req: omitQueryString },
      autoLogging: { ignore: (request) => request.url === "/api/v1/health" },
    }),
  );
  app.use(
    "/api/v1/payments/callback",
    createPaymentCallbackRoutes(
      featureTimeTravel ? withClockOffsetPerCall(confirmPaymentCallback, clockOffsetRepository) : confirmPaymentCallback,
    ),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1", healthRoutes(connection));
  if (featureTimeTravel) {
    app.use("/api/v1", clockOffsetPerRequest);
  }
  app.use("/api/v1", authenticate(authService.resolveSession, sessionCookie(appBaseUrl).name), requireSameOrigin(appBaseUrl));
  const authRateLimits = createAuthRateLimits(rateLimits, realClock);
  app.use("/api/v1/auth", authRoutes(authService, passwordResetService, appBaseUrl, authRateLimits));
  app.use(
    "/api/v1/account",
    accountRoutes(createAccountsService({ connection, businessClock, logger }), appBaseUrl, authRateLimits),
  );
  app.use(
    "/api/v1/references",
    createCatalogueRouter({
      connection,
      businessClock,
      catalogueSearch: createPrefixCatalogueSearch(connection),
      viewerStatusLookup: createViewerStatusLookup({ connection, businessClock }),
      referenceWaitlist: createReferenceWaitlist({ connection, logger, businessClock }),
    }),
  );
  app.use("/api/v1/references", createHoldRoutes(createPlaceHold({ connection, businessClock, logger })));
  app.use(
    "/api/v1/references",
    createWaitlistRoutes({
      joinWaitlist: createJoinWaitlist({ connection, businessClock }),
      leaveWaitlist: createLeaveWaitlist({ connection, businessClock }),
    }),
  );
  app.use(
    "/api/v1",
    createMemberBorrowingRoutes({
      listMemberBorrowings: createListMemberBorrowings({ connection, businessClock }),
      cancelHold: createCancelHold({ connection, businessClock, logger }),
    }),
  );
  app.use(
    "/api/v1",
    createDeskRoutes({
      deskSearch: createDeskSearch({ connection, businessClock }),
      borrowingHistory: createBorrowingHistory({ connection, businessClock }),
      confirmPickup: createConfirmPickup({ connection, businessClock }),
      recordReturn: createRecordReturn({ connection, businessClock, logger }),
    }),
  );
  app.use("/api/v1/me/wallet", createTopUpRoutes(createCreateTopUp({ connection, businessClock })));
  app.use("/api/v1/me/wallet", createWalletRoutes(createWalletQuery({ connection })));
  app.use(
    "/api/v1/mock-provider",
    createMockProviderRoutes(
      createPayWithMockProvider({ connection, realClock, paymentWebhookSecret, confirmPaymentCallback }),
    ),
  );
  if (featureTimeTravel) {
    app.use("/api/v1/dev", createDevClockRouter(createDevClockService({ clockOffsetRepository, realClock })));
  }
  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
