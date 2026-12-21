import { buildOpenApiDocument } from "#src/shared/http/openapi/build-document";
import { apiManifests, undocumentedBasePaths } from "#src/shared/http/openapi/manifest-table";
import { toOpenApiPath } from "#src/shared/http/openapi/parameters";
import type { Operation } from "#src/shared/http/route-set/operation";
import { createOpenApiTestApp } from "./openapi-test-app";

function operationKey(basePath: string, operation: Operation): string {
  return `${operation.method.toUpperCase()} ${toOpenApiPath(basePath + operation.path)}`;
}

function mountedOperationKeys(featureTimeTravel: boolean): string[] {
  const app = createOpenApiTestApp({ featureTimeTravel, featureApiDocs: true });
  return (app.locals.mountedOperations ?? [])
    .filter(({ basePath }) => !undocumentedBasePaths.includes(basePath))
    .map(({ basePath, operation }) => operationKey(basePath, operation));
}

function manifestOperationKeys(featureTimeTravel: boolean): string[] {
  return apiManifests({ featureTimeTravel }).flatMap(({ basePath, operations }) =>
    operations.map((operation) => operationKey(basePath, operation)),
  );
}

function documentOperationKeys(featureTimeTravel: boolean): string[] {
  const paths = buildOpenApiDocument(apiManifests({ featureTimeTravel })).paths as Record<string, object>;
  return Object.entries(paths).flatMap(([path, operations]) =>
    Object.keys(operations).map((method) => `${method.toUpperCase()} ${path}`),
  );
}

describe.each([true, false])("route coverage with featureTimeTravel %s", (featureTimeTravel) => {
  it("documents every mounted operation and mounts every documented one", () => {
    expect(new Set(mountedOperationKeys(featureTimeTravel))).toEqual(new Set(documentOperationKeys(featureTimeTravel)));
  });

  it("mounts each method and path once", () => {
    const keys = mountedOperationKeys(featureTimeTravel);

    expect(keys).toHaveLength(new Set(keys).size);
  });

  it("declares each method and path once in the manifests", () => {
    const keys = manifestOperationKeys(featureTimeTravel);

    expect(keys).toHaveLength(new Set(keys).size);
  });

  it("mounts the openapi route only outside the document", () => {
    const app = createOpenApiTestApp({ featureTimeTravel, featureApiDocs: true });
    const openApiKeys = (app.locals.mountedOperations ?? [])
      .filter(({ basePath }) => basePath === "/api/v1/openapi.json")
      .map(({ basePath, operation }) => operationKey(basePath, operation));

    expect(openApiKeys).toEqual(["GET /api/v1/openapi.json"]);
    expect(documentOperationKeys(featureTimeTravel)).not.toContain("GET /api/v1/openapi.json");
  });
});

describe("time travel routes in the document", () => {
  it("are present only with featureTimeTravel", () => {
    const isDevKey = (key: string) => key.includes(" /api/v1/dev/");

    expect(documentOperationKeys(true).filter(isDevKey).length).toBeGreaterThan(0);
    expect(documentOperationKeys(false).filter(isDevKey)).toEqual([]);
  });
});
