import { z } from "zod";
import { buildOpenApiDocument } from "#src/shared/http/openapi/build-document";
import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { emptyBodySchema, objectIdParamsSchema } from "#src/shared/http/route-set/shared-schemas";

const thingSchema = z.object({ id: z.string(), name: z.string() }).meta({ id: "Thing" });
const errorEnvelopeRef = { $ref: "#/components/schemas/ErrorEnvelope" };

const thingsManifest: ModuleManifest = {
  basePath: "/api/v1/things",
  operations: [
    defineOperation({
      method: "get",
      path: "/:id",
      summary: "Read a thing",
      access: "public",
      params: objectIdParamsSchema,
      notFoundMessage: "Thing not found",
      success: { status: 200, description: "The thing", schema: thingSchema },
      errorStatuses: [404],
    }),
    defineOperation({
      method: "patch",
      path: "/:id",
      summary: "Rename a thing",
      description: "Only the owner renames it.",
      access: "member",
      params: objectIdParamsSchema,
      notFoundMessage: "Thing not found",
      body: z.object({ name: z.string().min(1) }).strict(),
      success: { status: 200, description: "The renamed thing", schema: thingSchema },
      errorStatuses: [409, 400, 404],
      businessCodes: ["LIMIT_REACHED", "BALANCE_TOO_LOW"],
    }),
    defineOperation({
      method: "delete",
      path: "/:id",
      summary: "Delete a thing",
      access: "librarian",
      params: objectIdParamsSchema,
      notFoundMessage: "Thing not found",
      body: emptyBodySchema,
      success: { status: 204, description: "Deleted" },
      errorStatuses: [400, 403, 404],
    }),
  ],
};

const searchManifest: ModuleManifest = {
  basePath: "/api/v1/search",
  operations: [
    defineOperation({
      method: "get",
      path: "/",
      summary: "Search things",
      access: "signed-in",
      query: z.union([z.object({ email: z.email() }).strict(), z.object({ isbn: z.string().max(32) }).strict()]),
      success: { status: 200, description: "Matching things" },
      errorStatuses: [400],
    }),
    defineOperation({
      method: "get",
      path: "/page/",
      summary: "Search page",
      access: "public",
      query: z.object({ term: z.string(), limit: z.coerce.number().int().optional() }).strict(),
      success: { status: 200, description: "A page" },
      errorStatuses: [400],
    }),
    defineOperation({
      method: "post",
      path: "/callback",
      summary: "Provider callback",
      access: "provider",
      rawBody: true,
      body: z.strictObject({ paymentId: z.string() }),
      documentedHeaders: z.object({ "X-Signature": z.string() }),
      success: { status: 200, description: "Acknowledged" },
      errorStatuses: [400, 401],
    }),
  ],
};

const document = buildOpenApiDocument([thingsManifest, searchManifest]);
const paths = document.paths as Record<string, Record<string, OperationObject>>;

interface OperationObject {
  description?: string;
  security?: unknown;
  parameters?: unknown;
  requestBody?: unknown;
  responses: Record<string, { description: string; content?: Record<string, { schema: unknown }> }>;
}

function operationAt(path: string, method: string): OperationObject {
  const operation = paths[path]?.[method];
  if (!operation) throw new Error(`${method} ${path} is missing`);
  return operation;
}

const readThing = operationAt("/api/v1/things/{id}", "get");
const renameThing = operationAt("/api/v1/things/{id}", "patch");
const deleteThing = operationAt("/api/v1/things/{id}", "delete");
const searchThings = operationAt("/api/v1/search", "get");
const searchPage = operationAt("/api/v1/search/page", "get");
const providerCallback = operationAt("/api/v1/search/callback", "post");

describe("buildOpenApiDocument", () => {
  it("writes an OpenAPI 3.1 document with OpenAPI paths", () => {
    expect(document.openapi).toBe("3.1.0");
    expect(Object.keys(paths)).toEqual(["/api/v1/things/{id}", "/api/v1/search", "/api/v1/search/page", "/api/v1/search/callback"]);
    expect(Object.keys(paths["/api/v1/things/{id}"] ?? {})).toEqual(["get", "patch", "delete"]);
  });

  it("turns params into required path parameters and query into query parameters", () => {
    expect(readThing.parameters).toEqual([
      { name: "id", in: "path", required: true, schema: { type: "string", pattern: "^[0-9a-f]{24}$" } },
    ]);
    expect(searchPage.parameters).toEqual([
      { name: "term", in: "query", required: true, schema: { type: "string" } },
      { name: "limit", in: "query", required: false, schema: { type: "integer" } },
    ]);
  });

  it("turns documented headers into required header parameters", () => {
    expect(providerCallback.parameters).toEqual([{ name: "X-Signature", in: "header", required: true, schema: { type: "string" } }]);
  });

  it("flattens a union query into optional query parameters", () => {
    expect(searchThings.parameters).toEqual([
      { name: "email", in: "query", required: false, schema: { type: "string", format: "email" } },
      { name: "isbn", in: "query", required: false, schema: { type: "string", maxLength: 32 } },
    ]);
  });

  it("describes the body as a JSON request body, optional when it has a default", () => {
    expect(renameThing.requestBody).toEqual({
      required: true,
      content: {
        "application/json": {
          schema: { type: "object", properties: { name: { type: "string", minLength: 1 } }, required: ["name"], additionalProperties: false },
        },
      },
    });
    expect(deleteThing.requestBody).toMatchObject({ required: false });
    expect(providerCallback.requestBody).toMatchObject({
      required: true,
      content: { "application/json": { schema: { properties: { paymentId: { type: "string" } } } } },
    });
  });

  it("derives 401 and 403 from the access and merges them with the declared statuses", () => {
    expect(Object.keys(readThing.responses)).toEqual(["200", "404"]);
    expect(Object.keys(renameThing.responses)).toEqual(["200", "400", "401", "403", "404", "409"]);
    expect(Object.keys(deleteThing.responses)).toEqual(["204", "400", "401", "403", "404"]);
    expect(Object.keys(searchThings.responses)).toEqual(["200", "400", "401"]);
  });

  it("points every error status to the error envelope", () => {
    for (const status of ["400", "401", "403", "404", "409"]) {
      expect(renameThing.responses[status]?.content).toEqual({ "application/json": { schema: errorEnvelopeRef } });
    }
    expect(Object.keys((document.components as { schemas: object }).schemas)).toEqual(["ErrorEnvelope", "Thing"]);
  });

  it("gives a success response a body only when it has a schema", () => {
    expect(readThing.responses["200"]?.content).toEqual({ "application/json": { schema: { $ref: "#/components/schemas/Thing" } } });
    expect(deleteThing.responses["204"]).toEqual({ description: "Deleted" });
    expect(searchThings.responses["200"]).toEqual({ description: "Matching things" });
  });

  it("asks for the session cookie on every access except public and provider", () => {
    const sessionSecurity = [{ sessionCookie: [] }];

    expect(readThing.security).toBeUndefined();
    expect(providerCallback.security).toBeUndefined();
    expect(renameThing.security).toEqual(sessionSecurity);
    expect(deleteThing.security).toEqual(sessionSecurity);
    expect(searchThings.security).toEqual(sessionSecurity);
    expect(document.components).toMatchObject({
      securitySchemes: { sessionCookie: { type: "apiKey", in: "cookie", name: "sid" } },
    });
  });

  it("writes the business codes in the operation description", () => {
    expect(renameThing.description).toBe("Only the owner renames it.\n\nBusiness error codes: LIMIT_REACHED, BALANCE_TOO_LOW.");
    expect(readThing.description).toBeUndefined();
  });

  it("is a valid OpenAPI 3.1 document", async () => {
    const { Validator } = await import("@seriousme/openapi-schema-validator");
    const result = await new Validator().validate(JSON.parse(JSON.stringify(document)) as Record<string, unknown>);

    expect(result.errors).toBeUndefined();
    expect(result.valid).toBe(true);
  });
});
