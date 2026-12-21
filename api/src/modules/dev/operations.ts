import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { advanceClockSchema } from "./schemas";
import { devClockViewSchema } from "./service";

export const readClockOperation = defineOperation({
  method: "get",
  path: "/clock",
  summary: "Read the business clock",
  description: "Answers the time travel offset and the business time. Present only with FEATURE_TIME_TRAVEL.",
  access: "librarian",
  success: { status: 200, description: "The offset and the business time", schema: devClockViewSchema },
  errorStatuses: [],
});

export const advanceClockOperation = defineOperation({
  method: "post",
  path: "/clock",
  summary: "Move the business clock forward",
  description: "Adds days or hours to the time travel offset. Present only with FEATURE_TIME_TRAVEL.",
  access: "librarian",
  body: advanceClockSchema,
  success: { status: 200, description: "The new offset and the business time", schema: devClockViewSchema },
  errorStatuses: [400, 415],
});

export const devClockManifest: ModuleManifest = {
  basePath: "/api/v1/dev",
  operations: [readClockOperation, advanceClockOperation],
};
