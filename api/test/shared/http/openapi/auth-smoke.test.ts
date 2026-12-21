import { accountsManifest } from "#src/modules/accounts/operations";
import { authManifest } from "#src/modules/auth/operations";
import { healthManifest } from "#src/shared/http/health-operations";
import { buildOpenApiDocument } from "#src/shared/http/openapi/build-document";

interface SignUpPath {
  post: { requestBody: { content: { "application/json": { schema: { properties: { email: object } } } } } };
}

describe("auth, accounts and health in the OpenAPI document", () => {
  const document = buildOpenApiDocument([authManifest, accountsManifest, healthManifest]);

  it("is a valid OpenAPI 3.1 document", async () => {
    const { Validator } = await import("@seriousme/openapi-schema-validator");
    const result = await new Validator().validate(JSON.parse(JSON.stringify(document)) as Record<string, unknown>);

    expect(result.errors).toBeUndefined();
    expect(result.valid).toBe(true);
  });

  it("describes the signup email with the email format", () => {
    const paths = document.paths as Record<string, SignUpPath>;
    const signUpEmail = paths["/api/v1/auth/signup"]?.post.requestBody.content["application/json"].schema.properties.email;

    expect(signUpEmail).toMatchObject({ type: "string", format: "email" });
  });
});
