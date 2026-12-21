import type { Express } from "express";
import type { Connection } from "mongoose";
import { accountsManifest } from "#src/modules/accounts/operations";
import { accountRoutes } from "#src/modules/accounts/routes";
import { createAccountsService } from "#src/modules/accounts/service";
import { authManifest } from "#src/modules/auth/operations";
import { createPasswordResetService } from "#src/modules/auth/password-reset-service";
import { authRoutes } from "#src/modules/auth/routes";
import type { AuthService } from "#src/modules/auth/service";
import { catalogueManifest } from "#src/modules/catalogue/operations";
import { createCatalogueRouter } from "#src/modules/catalogue/routes";
import { createPrefixCatalogueSearch } from "#src/modules/catalogue/search/prefix-catalogue-search";
import { createBorrowingHistory } from "#src/modules/circulation/application/borrowing-history";
import { createCancelHold } from "#src/modules/circulation/application/cancel-hold";
import { createConfirmPickup } from "#src/modules/circulation/application/confirm-pickup";
import { createDeskSearch } from "#src/modules/circulation/application/desk-search";
import { createJoinWaitlist } from "#src/modules/circulation/application/join-waitlist";
import { createLeaveWaitlist } from "#src/modules/circulation/application/leave-waitlist";
import { createListMemberBorrowings } from "#src/modules/circulation/application/member-borrowings";
import { createPlaceHold } from "#src/modules/circulation/application/place-hold";
import { createRecordReturn } from "#src/modules/circulation/application/record-return";
import { createReferenceWaitlist } from "#src/modules/circulation/application/reference-waitlist-adapter";
import { createViewerStatusLookup } from "#src/modules/circulation/application/viewer-status";
import { borrowingsManifest } from "#src/modules/circulation/http/borrowing-operations";
import { createDeskRoutes } from "#src/modules/circulation/http/desk-routes";
import { createHoldRoutes } from "#src/modules/circulation/http/hold-routes";
import { createMemberBorrowingRoutes } from "#src/modules/circulation/http/member-borrowing-routes";
import { createWaitlistRoutes } from "#src/modules/circulation/http/waitlist-routes";
import { devClockManifest } from "#src/modules/dev/operations";
import { createDevClockRouter } from "#src/modules/dev/routes";
import { createDevClockService } from "#src/modules/dev/service";
import { importsManifest } from "#src/modules/imports/operations";
import { createImportsRepository } from "#src/modules/imports/repository";
import { createImportsRoutes } from "#src/modules/imports/routes";
import { createImportsService } from "#src/modules/imports/service";
import { createUploadService } from "#src/modules/imports/upload-service";
import type { ConfirmPaymentCallback } from "#src/modules/wallet/application/confirm-payment";
import { createCreateTopUp } from "#src/modules/wallet/application/create-top-up";
import { createPayWithMockProvider } from "#src/modules/wallet/application/mock-provider";
import { createWalletQuery } from "#src/modules/wallet/application/wallet-query";
import { createMockProviderRoutes } from "#src/modules/wallet/http/mock-provider-routes";
import { createTopUpRoutes } from "#src/modules/wallet/http/top-up-routes";
import { mockProviderManifest, walletManifest } from "#src/modules/wallet/http/wallet-operations";
import { createWalletRoutes } from "#src/modules/wallet/http/wallet-routes";
import type { BusinessClock, RealClock } from "#src/shared/clock/business-clock";
import type { ClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { createAuthRateLimits, type RateLimitSettings } from "#src/shared/http/rate-limits";
import { mountRouteSet } from "#src/shared/http/route-set/route-set";
import type { Logger } from "#src/shared/logging/logger";
import type { JobQueue } from "#src/shared/queue/job-queue";

export interface ApiRouteDependencies {
  connection: Connection;
  logger: Logger;
  jobQueue: JobQueue;
  businessClock: BusinessClock;
  realClock: RealClock;
  appBaseUrl: string;
  paymentWebhookSecret: string;
  rateLimits: RateLimitSettings;
  featureTimeTravel: boolean;
  clockOffsetRepository: ClockOffsetRepository;
  authService: AuthService;
  confirmPaymentCallback: ConfirmPaymentCallback;
}

export function mountApiRoutes(app: Express, dependencies: ApiRouteDependencies): void {
  const { connection, logger, jobQueue, businessClock, realClock, appBaseUrl, paymentWebhookSecret } = dependencies;
  const { rateLimits, featureTimeTravel, clockOffsetRepository, authService, confirmPaymentCallback } = dependencies;
  const passwordResetService = createPasswordResetService({ connection, realClock, appBaseUrl, logger });
  const authRateLimits = createAuthRateLimits(rateLimits, realClock);
  mountRouteSet(app, authManifest.basePath, authRoutes(authService, passwordResetService, appBaseUrl, authRateLimits));
  mountRouteSet(
    app,
    accountsManifest.basePath,
    accountRoutes(createAccountsService({ connection, businessClock, logger }), appBaseUrl, authRateLimits),
  );
  mountRouteSet(
    app,
    catalogueManifest.basePath,
    createCatalogueRouter({
      connection,
      businessClock,
      catalogueSearch: createPrefixCatalogueSearch(connection),
      viewerStatusLookup: createViewerStatusLookup({ connection, businessClock }),
      referenceWaitlist: createReferenceWaitlist({ connection, logger, businessClock }),
    }),
  );
  mountRouteSet(app, catalogueManifest.basePath, createHoldRoutes(createPlaceHold({ connection, businessClock, logger })));
  mountRouteSet(
    app,
    catalogueManifest.basePath,
    createWaitlistRoutes({
      joinWaitlist: createJoinWaitlist({ connection, businessClock }),
      leaveWaitlist: createLeaveWaitlist({ connection, businessClock }),
    }),
  );
  mountRouteSet(
    app,
    borrowingsManifest.basePath,
    createMemberBorrowingRoutes({
      listMemberBorrowings: createListMemberBorrowings({ connection, businessClock }),
      cancelHold: createCancelHold({ connection, businessClock, logger }),
    }),
  );
  mountRouteSet(
    app,
    borrowingsManifest.basePath,
    createDeskRoutes({
      deskSearch: createDeskSearch({ connection, businessClock }),
      borrowingHistory: createBorrowingHistory({ connection, businessClock }),
      confirmPickup: createConfirmPickup({ connection, businessClock }),
      recordReturn: createRecordReturn({ connection, businessClock, logger }),
    }),
  );
  mountRouteSet(
    app,
    importsManifest.basePath,
    createImportsRoutes(
      createImportsService(createImportsRepository(connection)),
      createUploadService({ connection, realClock, jobQueue, logger }),
    ),
  );
  mountRouteSet(app, walletManifest.basePath, createTopUpRoutes(createCreateTopUp({ connection, businessClock })));
  mountRouteSet(app, walletManifest.basePath, createWalletRoutes(createWalletQuery({ connection })));
  mountRouteSet(
    app,
    mockProviderManifest.basePath,
    createMockProviderRoutes(
      createPayWithMockProvider({ connection, realClock, paymentWebhookSecret, confirmPaymentCallback }),
    ),
  );
  if (featureTimeTravel) {
    mountRouteSet(
      app,
      devClockManifest.basePath,
      createDevClockRouter(createDevClockService({ clockOffsetRepository, realClock })),
    );
  }
}
