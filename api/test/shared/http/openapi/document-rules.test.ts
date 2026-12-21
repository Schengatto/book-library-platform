import { z, type ZodType } from "zod";
import { confirmPaymentOperation } from "#src/modules/wallet/http/wallet-operations";
import { buildOpenApiDocument } from "#src/shared/http/openapi/build-document";
import { apiManifests } from "#src/shared/http/openapi/manifest-table";
import { toOpenApiPath } from "#src/shared/http/openapi/parameters";
import type { Operation } from "#src/shared/http/route-set/operation";
import { emptyBodySchema } from "#src/shared/http/route-set/shared-schemas";

interface OperationObject {
  tags?: string[];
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

  it("gives every non-GET operation but the payment callback a parsed JSON body", () => {
    const withoutParsedBody = writeOperations.filter((entry) => !hasParsedJsonBody(entry)).map(({ key }) => key);

    expect(withoutParsedBody).toEqual([paymentCallbackKey]);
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
