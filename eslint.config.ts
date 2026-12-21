import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const repositoryRoot = import.meta.dirname;
const clockGuardMessage = "Use a clock from api/src/shared/clock";
const routeSetGuardMessage = "Declare routes through the route set in api/src/shared/http/route-set";

const clockSelectors = [
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: clockGuardMessage },
  { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: clockGuardMessage },
  { selector: "MemberExpression[object.name='Temporal'][property.name='Now']", message: clockGuardMessage },
];

const routeCallSelector = {
  selector:
    "CallExpression[callee.object.name=/^(router|app)$/][callee.property.name=/^(get|post|patch|put|delete|all|route)$/]",
  message: routeSetGuardMessage,
};

const useWithFunctionSelector = {
  selector:
    "CallExpression[callee.object.name=/^(router|app)$/][callee.property.name='use'] > :matches(ArrowFunctionExpression, FunctionExpression)",
  message: routeSetGuardMessage,
};

const expressRouterSelector = {
  selector: "CallExpression[callee.object.name='express'][callee.property.name='Router']",
  message: routeSetGuardMessage,
};

const routeSetSelectors = [routeCallSelector, useWithFunctionSelector, expressRouterSelector];

const routerImportRestriction = { name: "express", importNames: ["Router"], message: routeSetGuardMessage };

export default defineConfig(
  { ignores: ["**/dist/**", "**/coverage/**", "**/node_modules/**", ".tmp/**", "api/scripts/**", "api/test/scripts/**"] },
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["eslint.config.ts", "api/jest.config.ts"],
          defaultProject: "api/tsconfig.json",
        },
        tsconfigRootDir: repositoryRoot,
      },
    },
    rules: {
      "max-lines": ["error", { max: 180, skipBlankLines: true, skipComments: true }],
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
    },
  },
  {
    files: ["api/**/*.ts"],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
  },
  {
    files: ["web/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["api/test/**/*.ts", "api/features/**/*.ts", "web/src/**/*.test.{ts,tsx}", "web/src/test/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
    },
  },
  {
    files: ["api/src/**/*.ts"],
    ignores: ["api/src/shared/clock/**", "api/src/shared/http/route-set/**", "api/src/app.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...clockSelectors, ...routeSetSelectors],
      "no-restricted-imports": ["error", { paths: [routerImportRestriction] }],
    },
  },
  {
    files: ["api/src/shared/http/route-set/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...clockSelectors] },
  },
  {
    files: ["api/src/app.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...clockSelectors, routeCallSelector, expressRouterSelector],
      "no-restricted-imports": ["error", { paths: [routerImportRestriction] }],
    },
  },
  {
    files: ["api/src/shared/clock/**/*.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...routeSetSelectors],
      "no-restricted-imports": ["error", { paths: [routerImportRestriction] }],
    },
  },
  {
    files: ["api/src/**/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "mongoose", message: "Domain code must not import mongoose" }, routerImportRestriction],
          patterns: [{ group: ["mongoose/*"], message: "Domain code must not import mongoose" }],
        },
      ],
    },
  },
);
