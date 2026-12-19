import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const repositoryRoot = import.meta.dirname;
const clockGuardMessage = "Use a clock from api/src/shared/clock";

export default defineConfig(
  { ignores: ["**/dist/**", "**/coverage/**", "**/node_modules/**", ".tmp/**", ".superpowers/**", "api/scripts/**", "api/test/scripts/**"] },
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
    ignores: ["api/src/shared/clock/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: clockGuardMessage,
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: clockGuardMessage,
        },
        {
          selector: "MemberExpression[object.name='Temporal'][property.name='Now']",
          message: clockGuardMessage,
        },
      ],
    },
  },
  {
    files: ["api/src/**/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "mongoose", message: "Domain code must not import mongoose" }],
          patterns: [{ group: ["mongoose/*"], message: "Domain code must not import mongoose" }],
        },
      ],
    },
  },
);
