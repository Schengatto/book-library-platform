import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const clockGuardMessage = "Use a clock from api/src/shared/clock";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/coverage/**", "**/node_modules/**", ".tmp/**", ".superpowers/**"] },
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommended],
    rules: {
      "max-lines": ["error", { max: 180, skipBlankLines: true, skipComments: true }],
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
