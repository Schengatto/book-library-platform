import { z, type ZodType } from "zod";
import { confirmPaymentOperation } from "#src/modules/wallet/http/wallet-operations";
import { buildOpenApiDocument } from "#src/shared/http/openapi/build-document";
import { apiManifests } from "#src/shared/http/openapi/manifest-table";
import { toOpenApiPath } from "#src/shared/http/openapi/parameters";
import type { Operation } from "#src/shared/http/route-set/operation";
import { emptyBodySchema } from "#src/shared/http/route-set/shared-schemas";

type SchemaNode = Record<string, unknown>;

interface OperationObject {
  tags?: string[];
  responses?: Record<string, { content?: Record<string, { schema: SchemaNode }> }>;
  parameters?: { name: string; in: string; required: boolean }[];
  requestBody?: { required: boolean; content: Record<string, { schema: { properties?: Record<string, object> } }> };
}

interface DocumentedOperation {
  key: string;
  operation: Operation;
  documented: OperationObject | undefined;
}

function documentedOperationsOf(featureTimeTravel: boolean): DocumentedOperation[] {
  const manifests = apiManifests({ featureTimeTravel });
  const paths = buildOpenApiDocument(manifests).paths as Record<string, Record<string, OperationObject>>;
  return manifests.flatMap(({ basePath, operations }) =>
    operations.map((operation) => {
      const path = toOpenApiPath(basePath + operation.path);
      return { key: `${operation.method.toUpperCase()} ${path}`, operation, documented: paths[path]?.[operation.method] };
    }),
  );
}

function hasParsedJsonBody({ operation, documented }: DocumentedOperation): boolean {
  return operation.body !== undefined && !operation.rawBody && documented?.requestBody?.content["application/json"] !== undefined;
}

function convertsForOutput(schema: ZodType): boolean {
  try {
    z.toJSONSchema(schema, { io: "output" });
    return true;
  } catch {
    return false;
  }
}

const paymentCallbackKey = "POST /api/v1/payments/callback";
const importUploadKey = "POST /api/v1/imports";

const componentPrefix = "#/components/schemas/";

function componentSchemasOf(featureTimeTravel: boolean): Record<string, SchemaNode> {
  const { components } = buildOpenApiDocument(apiManifests({ featureTimeTravel })) as { components: { schemas: Record<string, SchemaNode> } };
  return components.schemas;
}

function isClosedSchema(node: SchemaNode, components: Record<string, SchemaNode>): boolean {
  const schema = typeof node.$ref === "string" ? (components[node.$ref.replace(componentPrefix, "")] ?? {}) : node;
  const members = (schema.anyOf ?? schema.oneOf) as SchemaNode[] | undefined;
  if (members) return members.every((member) => isClosedSchema(member, components));
  return schema.additionalProperties === false;
}

function hasClosedSuccessSchema({ operation, documented }: DocumentedOperation, components: Record<string, SchemaNode>): boolean {
  const schema = documented?.responses?.[String(operation.success.status)]?.content?.["application/json"]?.schema;
  return schema !== undefined && isClosedSchema(schema, components);
}

describe.each([true, false])("document rules with featureTimeTravel %s", (featureTimeTravel) => {
  const documentedOperations = documentedOperationsOf(featureTimeTravel);
  const writeOperations = documentedOperations.filter(({ operation }) => operation.method !== "get");

  it("is a valid OpenAPI 3.1 document", async () => {
    const { Validator } = await import("@seriousme/openapi-schema-validator");
    const document = buildOpenApiDocument(apiManifests({ featureTimeTravel }));
    const result = await new Validator().validate(JSON.parse(JSON.stringify(document)) as Record<string, unknown>);

    expect(result.errors).toBeUndefined();
    expect(result.valid).toBe(true);
  });

  it("gives every non-GET operation but the payment callback and the file upload a parsed JSON body", () => {
    const withoutParsedBody = writeOperations.filter((entry) => !hasParsedJsonBody(entry)).map(({ key }) => key);

    expect(withoutParsedBody).toEqual([importUploadKey, paymentCallbackKey]);
  });

  it("documents the file upload as a text/csv request body", () => {
    const upload = documentedOperations.find(({ key }) => key === importUploadKey);

    expect(Object.keys(upload?.documented?.requestBody?.content ?? {})).toEqual(["text/csv"]);
    expect(upload?.documented?.requestBody?.required).toBe(true);
  });

  it("does not require a body where the operation takes no input", () => {
    const emptyBodyOperations = writeOperations.filter(({ operation }) => operation.body === emptyBodySchema);

    expect(emptyBodyOperations.length).toBeGreaterThan(0);
    expect(emptyBodyOperations.filter(({ documented }) => documented?.requestBody?.required !== false)).toEqual([]);
  });

  it("documents the raw body and the signature headers of the payment callback", () => {
    const callback = documentedOperations.find(({ key }) => key === paymentCallbackKey);

    expect(callback?.operation).toBe(confirmPaymentOperation);
    expect(callback?.operation.rawBody).toBe(true);
    expect(callback?.documented?.requestBody?.content["application/json"]).toBeDefined();
    expect(callback?.documented?.parameters).toEqual([
      expect.objectContaining({ name: "X-Timestamp", in: "header", required: true }),
      expect.objectContaining({ name: "X-Signature", in: "header", required: true }),
    ]);
  });

  it("has no transform in any response schema", () => {
    const withTransform = documentedOperations
      .filter(({ operation }) => operation.success.schema !== undefined && !convertsForOutput(operation.success.schema))
      .map(({ key }) => key);

    expect(withTransform).toEqual([]);
  });

  it("gives every 200 and 201 answer a schema without additional properties", () => {
    const components = componentSchemasOf(featureTimeTravel);
    const openAnswers = documentedOperations
      .filter(({ operation }) => operation.success.status === 200 || operation.success.status === 201)
      .filter((entry) => !hasClosedSuccessSchema(entry, components))
      .map(({ key }) => key);

    expect(openAnswers).toEqual([]);
  });

  it("tags every operation with its module", () => {
    expect(documentedOperations.filter(({ documented }) => documented?.tags?.length !== 1)).toEqual([]);
    expect(documentedOperations.find(({ key }) => key === "POST /api/v1/auth/login")?.documented?.tags).toEqual(["auth"]);
  });

  it("describes the signup email with the email format", () => {
    const signUp = documentedOperations.find(({ key }) => key === "POST /api/v1/auth/signup");
    const signUpEmail = signUp?.documented?.requestBody?.content["application/json"]?.schema.properties?.email;

    expect(signUpEmail).toMatchObject({ type: "string", format: "email" });
  });
});
