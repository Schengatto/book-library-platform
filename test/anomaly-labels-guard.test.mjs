import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function readSource(relativePath) {
  return readFile(path.join(repositoryRoot, relativePath), "utf8");
}

describe("anomaly labels of the web app", () => {
  it("label every anomaly kind of the api", async () => {
    const kindsSource = await readSource("api/src/modules/catalogue/import/anomaly-kinds.ts");
    const labelsSource = await readSource("web/src/features/imports/anomaly-labels.ts");
    const apiKinds = [...kindsSource.matchAll(/"([A-Z][A-Z_]+)"/g)].map((match) => match[1]);
    const labelledKinds = new Set([...labelsSource.matchAll(/^\s+([A-Z][A-Z_]+):/gm)].map((match) => match[1]));

    assert.ok(apiKinds.length > 0);
    assert.deepEqual(
      apiKinds.filter((kind) => !labelledKinds.has(kind)),
      [],
    );
  });
});
