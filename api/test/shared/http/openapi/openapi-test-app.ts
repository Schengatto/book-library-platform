import { createConnection } from "mongoose";
import pino from "pino";
import { createApp } from "#src/app";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { FakeClock } from "#src/shared/clock/fake-clock";

export interface OpenApiTestAppFlags {
  featureTimeTravel: boolean;
  featureApiDocs: boolean;
}

export function createOpenApiTestApp({ featureTimeTravel, featureApiDocs }: OpenApiTestAppFlags) {
  return createApp({
    connection: createConnection(),
    logger: pino({ level: "silent" }),
    businessClock: new FakeClock(new Date("2027-01-01T00:00:00Z")),
    realClock: systemRealClock,
    appBaseUrl: "http://localhost:8080",
    paymentWebhookSecret: "test-webhook-secret",
    featureTimeTravel,
    featureApiDocs,
  });
}
