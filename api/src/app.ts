import express, { type Express } from "express";
import helmet from "helmet";
import type { Connection } from "mongoose";
import { pinoHttp } from "pino-http";
import { createAuthService } from "#src/modules/auth/service";
import { apiDocsBasePath } from "#src/modules/docs/operations";
import { apiDocsRoutes } from "#src/modules/docs/routes";
import { IMPORT_UPLOAD_MEDIA_TYPE, importsManifest } from "#src/modules/imports/operations";
import { sessionCookie } from "#src/modules/auth/session-cookie";
import { createConfirmPaymentCallback } from "#src/modules/wallet/application/confirm-payment";
import { createPaymentCallbackRoutes } from "#src/modules/wallet/http/payment-callback-routes";
import { paymentCallbackManifest } from "#src/modules/wallet/http/wallet-operations";
import { mountApiRoutes } from "#src/mount-api-routes";
import type { BusinessClock, RealClock } from "#src/shared/clock/business-clock";
import { createClockOffsetRepository, type ClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { withClockOffsetPerCall } from "#src/shared/clock/with-clock-offset-per-call";
import { authenticate } from "#src/shared/http/authenticate";
import { readClockOffsetPerRequest } from "#src/shared/http/clock-offset-per-request";
import { errorHandler } from "#src/shared/http/error-handler";
import { healthManifest } from "#src/shared/http/health-operations";
import { healthRoutes } from "#src/shared/http/health-routes";
import { notFoundHandler } from "#src/shared/http/not-found-handler";
import { buildOpenApiDocument } from "#src/shared/http/openapi/build-document";
import { apiManifests } from "#src/shared/http/openapi/manifest-table";
import { openApiDocumentBasePath, openApiRoutes } from "#src/shared/http/openapi/openapi-routes";
import { DEFAULT_RATE_LIMITS, type RateLimitSettings } from "#src/shared/http/rate-limits";
import { assignRequestId } from "#src/shared/http/request-id";
import { requireSameOrigin, type MediaTypeException } from "#src/shared/http/require-same-origin";
import { responseContractCheck } from "#src/shared/http/route-set/response-contract";
import { mountRouteSet } from "#src/shared/http/route-set/route-set";
import type { Logger } from "#src/shared/logging/logger";
import type { JobQueue } from "#src/shared/queue/job-queue";
import { omitQueryString } from "#src/shared/logging/omit-query-string";

export interface AppDependencies {
  connection: Connection;
  logger: Logger;
  jobQueue: JobQueue;
  businessClock: BusinessClock;
  realClock: RealClock;
  appBaseUrl: string;
  paymentWebhookSecret: string;
  trustProxyHops?: number;
  rateLimits?: RateLimitSettings;
  featureTimeTravel?: boolean;
  featureApiDocs?: boolean;
  clockOffsetRepository?: ClockOffsetRepository;
  validateResponses?: boolean;
}

const CSV_UPLOAD_EXCEPTIONS: readonly MediaTypeException[] = [
  { method: "POST", path: importsManifest.basePath, mediaType: IMPORT_UPLOAD_MEDIA_TYPE },
];

export function createApp(dependencies: AppDependencies): Express {
  const {
    connection,
    logger,
    jobQueue,
    businessClock,
    realClock,
    appBaseUrl,
    paymentWebhookSecret,
    trustProxyHops = 1,
    rateLimits = DEFAULT_RATE_LIMITS,
    featureTimeTravel = false,
    featureApiDocs = false,
    clockOffsetRepository = createClockOffsetRepository(connection),
    validateResponses = false,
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
  const app = express();
  if (validateResponses) {
    app.use(responseContractCheck());
  }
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
  mountRouteSet(
    app,
    paymentCallbackManifest.basePath,
    createPaymentCallbackRoutes(
      featureTimeTravel ? withClockOffsetPerCall(confirmPaymentCallback, clockOffsetRepository) : confirmPaymentCallback,
    ),
  );
  app.use(express.json({ limit: "100kb" }));
  mountRouteSet(app, healthManifest.basePath, healthRoutes(connection));
  if (featureApiDocs) {
    mountRouteSet(app, openApiDocumentBasePath, openApiRoutes(buildOpenApiDocument(apiManifests({ featureTimeTravel }))));
    mountRouteSet(app, apiDocsBasePath, apiDocsRoutes());
  }
  if (featureTimeTravel) {
    app.use("/api/v1", clockOffsetPerRequest);
  }
  app.use("/api/v1", authenticate(authService.resolveSession, sessionCookie(appBaseUrl).name), requireSameOrigin(appBaseUrl, CSV_UPLOAD_EXCEPTIONS));
  mountApiRoutes(app, {
    connection,
    logger,
    jobQueue,
    businessClock,
    realClock,
    appBaseUrl,
    paymentWebhookSecret,
    rateLimits,
    featureTimeTravel,
    clockOffsetRepository,
    authService,
    confirmPaymentCallback,
  });
  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
