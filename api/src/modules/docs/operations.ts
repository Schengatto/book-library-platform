import { defineOperation } from "#src/shared/http/route-set/operation";

export const apiDocsBasePath = "/api/docs";

export const readSwaggerInitializerOperation = defineOperation({
  method: "get",
  path: "/swagger-initializer.js",
  summary: "Read the script that starts Swagger UI on the OpenAPI document",
  access: "public",
  success: { status: 200, description: "The Swagger UI initializer script" },
  errorStatuses: [],
});
