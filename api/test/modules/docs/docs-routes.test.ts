import request from "supertest";
import { createOpenApiTestApp } from "../../shared/http/openapi/openapi-test-app";

const expectedApiDocsPolicy =
  "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'";

describe("Swagger UI page at /api/docs/", () => {
  describe("with featureApiDocs", () => {
    const app = createOpenApiTestApp({ featureTimeTravel: false, featureApiDocs: true });

    it("answers the Swagger UI page with its own Content-Security-Policy", async () => {
      const response = await request(app).get("/api/docs/");

      expect(response.status).toBe(200);
      expect(response.headers["content-type"]).toMatch(/^text\/html/);
      expect(response.text).toContain('<script src="./swagger-initializer.js"');
      expect(response.headers["content-security-policy"]).toBe(expectedApiDocsPolicy);
    });

    it("serves an initializer pointing at the api document with the online validator off", async () => {
      const response = await request(app).get("/api/docs/swagger-initializer.js");

      expect(response.status).toBe(200);
      expect(response.headers["content-type"]).toMatch(/^text\/javascript/);
      expect(response.text).toContain('url: "/api/v1/openapi.json"');
      expect(response.text).toContain("validatorUrl: null");
      expect(response.text).toContain("queryConfigEnabled: false");
      expect(response.text).not.toContain("petstore");
      expect(response.headers["content-security-policy"]).toBe(expectedApiDocsPolicy);
    });

    it("serves the Swagger UI bundle from the installed package", async () => {
      const response = await request(app).get("/api/docs/swagger-ui-bundle.js");

      expect(response.status).toBe(200);
      expect(response.headers["content-security-policy"]).toBe(expectedApiDocsPolicy);
    });

    it.each(["/api/docs/package.json", "/api/docs/swagger-ui-bundle.js.map", "/api/docs/oauth2-redirect.html"])(
      "answers 404 NOT_FOUND for %s, which the page does not need",
      async (path) => {
        const response = await request(app).get(path);

        expect(response.status).toBe(404);
        expect(response.body.error.code).toBe("NOT_FOUND");
      },
    );

    it("keeps the helmet Content-Security-Policy on /api/v1", async () => {
      const response = await request(app).get("/api/v1/openapi.json");

      expect(response.headers["content-security-policy"]).toContain("upgrade-insecure-requests");
      expect(response.headers["content-security-policy"]).not.toBe(expectedApiDocsPolicy);
    });
  });

  it("answers 404 NOT_FOUND without featureApiDocs", async () => {
    const app = createOpenApiTestApp({ featureTimeTravel: false, featureApiDocs: false });

    const response = await request(app).get("/api/docs/");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { code: "NOT_FOUND", message: "Resource not found", details: {} } });
  });
});
