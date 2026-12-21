import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { convertResponseSchema, type ComponentSchemas } from "./convert-schema";
import { errorEnvelopeSchema } from "./error-envelope";
import { operationObjectOf, sessionSecuritySchemeName } from "./operation-object";
import { toOpenApiPath } from "./parameters";

export type OpenApiDocument = Record<string, unknown>;

const documentInfo = {
  title: "Book Library Platform API",
  version: "0.1.0",
  description: [
    "Try it out works only when this page is opened from the web origin (http://localhost:8080/api/docs/): from the api port 3000 the Origin check answers 403 FORBIDDEN to every write.",
    "Authorize is not needed: POST /auth/login on this page sets the session cookie, which the browser then sends on every call.",
    "The rate limits apply to Try it out like to any other client.",
    "The payment callback can not be called from this page: it needs the HMAC signature of the payment provider.",
  ].join("\n\n"),
};

const securitySchemes = {
  [sessionSecuritySchemeName]: {
    type: "apiKey",
    in: "cookie",
    name: "sid",
    description: "Named __Host-sid when the api is served over https",
  },
};

export function buildOpenApiDocument(manifests: readonly ModuleManifest[]): OpenApiDocument {
  const componentSchemas: ComponentSchemas = {};
  convertResponseSchema(errorEnvelopeSchema, componentSchemas);
  const paths: Record<string, Record<string, unknown>> = {};
  for (const manifest of manifests) {
    const tags = manifest.tag === undefined ? {} : { tags: [manifest.tag] };
    for (const operation of manifest.operations) {
      const path = toOpenApiPath(manifest.basePath + operation.path);
      paths[path] = { ...paths[path], [operation.method]: { ...tags, ...operationObjectOf(operation, componentSchemas) } };
    }
  }
  return {
    openapi: "3.1.0",
    info: documentInfo,
    paths,
    components: { schemas: componentSchemas, securitySchemes },
  };
}
