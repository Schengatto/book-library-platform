import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const eslint = new ESLint({
  cwd: repositoryRoot,
  overrideConfig: { ...tseslint.configs.disableTypeChecked, files: ["**/*.ts"] },
});

async function ruleIdsFor(virtualPath, source) {
  const [result] = await eslint.lintText(source, {
    filePath: path.join(repositoryRoot, virtualPath),
  });
  return result.messages.map((message) => message.ruleId);
}

const dateInModule = [
  "export const createdAt = new Date();",
  "export const stamp = Date.now();",
  "export const instant = Temporal.Now.instant();",
].join("\n");

const mongooseInDomain = 'import mongoose from "mongoose";\nexport const connection = mongoose;\n';

const tooLong = Array.from({ length: 181 }, (_, index) => `export const value${index} = ${index};`).join("\n");

describe("repository lint guards", () => {
  it("flags new Date(), Date.now() and Temporal.Now outside the clock", async () => {
    const ruleIds = await ruleIdsFor("api/src/modules/catalogue/service.ts", dateInModule);

    assert.equal(ruleIds.filter((ruleId) => ruleId === "no-restricted-syntax").length, 3);
  });

  it("allows the same code inside api/src/shared/clock", async () => {
    const ruleIds = await ruleIdsFor("api/src/shared/clock/business-clock.ts", dateInModule);

    assert.equal(ruleIds.includes("no-restricted-syntax"), false);
  });

  it("allows new Date(value) with an argument", async () => {
    const ruleIds = await ruleIdsFor(
      "api/src/modules/catalogue/service.ts",
      "export const parsed = new Date('2026-03-10');",
    );

    assert.equal(ruleIds.includes("no-restricted-syntax"), false);
  });

  it("flags a mongoose import in a domain folder", async () => {
    const ruleIds = await ruleIdsFor(
      "api/src/modules/circulation/domain/borrowing.ts",
      mongooseInDomain,
    );

    assert.equal(ruleIds.includes("no-restricted-imports"), true);
  });

  it("flags a mongoose import in the shared domain folder", async () => {
    const ruleIds = await ruleIdsFor("api/src/shared/domain/money.ts", mongooseInDomain);

    assert.equal(ruleIds.includes("no-restricted-imports"), true);
  });

  it("flags a mongoose subpath import in a domain folder", async () => {
    const ruleIds = await ruleIdsFor(
      "api/src/modules/circulation/domain/borrowing.ts",
      'import { Types } from "mongoose/lib/x";\nexport const id = Types;\n',
    );

    assert.equal(ruleIds.includes("no-restricted-imports"), true);
  });

  it("allows a mongoose import outside domain folders", async () => {
    const ruleIds = await ruleIdsFor(
      "api/src/modules/circulation/infrastructure/borrowing-repository.ts",
      mongooseInDomain,
    );

    assert.equal(ruleIds.includes("no-restricted-imports"), false);
  });

  for (const [name, source, expectedRule] of [
    ["router.get", "router.get('/x', handler);", "no-restricted-syntax"],
    ["app.post", "app.post('/x', handler);", "no-restricted-syntax"],
    ["express.Router()", "export const created = express.Router();", "no-restricted-syntax"],
    ["router.use with a function", "router.use(async (request, response) => {});", "no-restricted-syntax"],
    ["a Router import from express", 'import { Router } from "express";\nexport const created = Router;\n', "no-restricted-imports"],
  ]) {
    it(`flags ${name} in a module file`, async () => {
      const ruleIds = await ruleIdsFor("api/src/modules/catalogue/routes.ts", source);

      assert.equal(ruleIds.includes(expectedRule), true);
    });
  }

  it("flags a direct route call inside api/src/shared/clock", async () => {
    const ruleIds = await ruleIdsFor("api/src/shared/clock/x.ts", "router.get('/x', handler);");

    assert.equal(ruleIds.includes("no-restricted-syntax"), true);
  });

  it("flags a Router import in a domain folder", async () => {
    const ruleIds = await ruleIdsFor(
      "api/src/modules/circulation/domain/x.ts",
      'import { Router } from "express";\nexport const created = Router;\n',
    );

    assert.equal(ruleIds.includes("no-restricted-imports"), true);
  });

  it("allows the route calls and the Router import inside the route set", async () => {
    const source = "router.get('/x', handler);\napp.post('/x', handler);\nrouter.use(async () => {});\n";
    const importSource = 'import { Router } from "express";\nexport const created = Router();\n';

    const syntaxRuleIds = await ruleIdsFor("api/src/shared/http/route-set/x.ts", source);
    const importRuleIds = await ruleIdsFor("api/src/shared/http/route-set/x.ts", importSource);

    assert.equal(syntaxRuleIds.includes("no-restricted-syntax"), false);
    assert.equal(importRuleIds.includes("no-restricted-imports"), false);
  });

  for (const [name, source, expectedRule] of [
    ["app.get", "app.get('/x', handler);", "no-restricted-syntax"],
    ["express.Router()", "export const created = express.Router();", "no-restricted-syntax"],
    ["a Router import from express", 'import { Router } from "express";\nexport const created = Router;\n', "no-restricted-imports"],
  ]) {
    it(`flags ${name} in api/src/app.ts`, async () => {
      const ruleIds = await ruleIdsFor("api/src/app.ts", source);

      assert.equal(ruleIds.includes(expectedRule), true);
    });
  }

  it("allows app.use with a middleware or a function in api/src/app.ts", async () => {
    const source = "app.use(helmet());\napp.use((request, response, next) => {\n  next();\n});\n";

    const ruleIds = await ruleIdsFor("api/src/app.ts", source);

    assert.equal(ruleIds.includes("no-restricted-syntax"), false);
  });

  it("keeps the clock guard inside the route set and app.ts", async () => {
    for (const virtualPath of ["api/src/shared/http/route-set/x.ts", "api/src/app.ts"]) {
      const ruleIds = await ruleIdsFor(virtualPath, dateInModule);

      assert.equal(ruleIds.filter((ruleId) => ruleId === "no-restricted-syntax").length, 3);
    }
  });

  it("allows map and set calls and non-function use calls in a module file", async () => {
    const source = "const lookup = new Map();\nlookup.get(key);\nconst seen = new Set();\nseen.delete(key);\napp.use(helmet());\n";

    const ruleIds = await ruleIdsFor("api/src/modules/catalogue/service.ts", source);

    assert.equal(ruleIds.includes("no-restricted-syntax"), false);
  });

  it("flags a source file longer than 180 lines", async () => {
    const ruleIds = await ruleIdsFor("api/src/shared/too-long.ts", tooLong);

    assert.equal(ruleIds.includes("max-lines"), true);
  });

  it("accepts a source file of exactly 180 lines", async () => {
    const source = tooLong.split("\n").slice(0, 180).join("\n");

    const ruleIds = await ruleIdsFor("api/src/shared/limit.ts", source);

    assert.equal(ruleIds.includes("max-lines"), false);
  });
});
