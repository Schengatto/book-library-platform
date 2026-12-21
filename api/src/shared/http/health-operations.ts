import { z } from "zod";
import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";

export const healthOperation = defineOperation({
  method: "get",
  path: "/health",
  summary: "Check that the api and MongoDB are reachable",
  description: 'Answers 503 with { "status": "unavailable" }, outside the error envelope, when MongoDB is not reachable.',
  access: "public",
  success: { status: 200, description: "The api and MongoDB are reachable", schema: z.strictObject({ status: z.literal("ok") }) },
  errorStatuses: [],
});

export const healthManifest: ModuleManifest = {
  basePath: "/api/v1",
  operations: [healthOperation],
};
