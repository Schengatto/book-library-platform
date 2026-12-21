import { committedOpenApiDocumentText } from "#src/shared/http/openapi/document-text";

function restoreBaseUrl(previousBaseUrl: string | undefined): void {
  if (previousBaseUrl === undefined) {
    delete process.env.APP_BASE_URL;
    return;
  }
  process.env.APP_BASE_URL = previousBaseUrl;
}

function documentTextWithBaseUrl(appBaseUrl: string): string {
  const previousBaseUrl = process.env.APP_BASE_URL;
  process.env.APP_BASE_URL = appBaseUrl;
  try {
    return committedOpenApiDocumentText();
  } finally {
    restoreBaseUrl(previousBaseUrl);
  }
}

describe("committed OpenAPI document text", () => {
  const documentText = committedOpenApiDocumentText();

  it("ends with a newline", () => {
    expect(documentText.endsWith("}\n")).toBe(true);
  });

  it("indents with two spaces", () => {
    expect(documentText.startsWith('{\n  "openapi": "3.1.0",\n')).toBe(true);
  });

  it("gives the same text on two runs", () => {
    expect(committedOpenApiDocumentText()).toBe(documentText);
  });

  it("leaves the time travel paths out", () => {
    const paths = Object.keys((JSON.parse(documentText) as { paths: Record<string, unknown> }).paths);

    expect(paths.some((path) => path.startsWith("/api/v1/dev"))).toBe(false);
  });

  it("gives the same text whether the api is served over http or https", () => {
    expect(documentTextWithBaseUrl("http://library.example")).toBe(documentTextWithBaseUrl("https://library.example"));
  });
});
