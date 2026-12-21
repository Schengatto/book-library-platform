import request from "supertest";
import { buildOpenApiDocument } from "#src/shared/http/openapi/build-document";
import { apiManifests } from "#src/shared/http/openapi/manifest-table";
import { createOpenApiTestApp } from "./openapi-test-app";

describe("GET /api/v1/openapi.json", () => {
  it("answers the document built from the manifests with featureApiDocs", async () => {
    const app = createOpenApiTestApp({ featureTimeTravel: false, featureApiDocs: true });

    const response = await request(app).get("/api/v1/openapi.json");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^application\/json/);
    expect(response.body).toEqual(JSON.parse(JSON.stringify(buildOpenApiDocument(apiManifests({ featureTimeTravel: false })))));
  });

  it("answers 404 NOT_FOUND without featureApiDocs", async () => {
    const app = createOpenApiTestApp({ featureTimeTravel: false, featureApiDocs: false });

    const response = await request(app).get("/api/v1/openapi.json");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { code: "NOT_FOUND", message: "Resource not found", details: {} } });
  });
});
