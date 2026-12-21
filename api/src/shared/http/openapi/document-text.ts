import { buildOpenApiDocument } from "./build-document";
import { apiManifests } from "./manifest-table";

const indentSpaces = 2;

export function committedOpenApiDocumentText(): string {
  const document = buildOpenApiDocument(apiManifests({ featureTimeTravel: false }));
  return `${JSON.stringify(document, null, indentSpaces)}\n`;
}
