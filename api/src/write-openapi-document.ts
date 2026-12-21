import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { committedOpenApiDocumentText } from "#src/shared/http/openapi/document-text";

const documentPath = resolve(__dirname, "../../docs/openapi.json");

writeFile(documentPath, committedOpenApiDocumentText()).then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
