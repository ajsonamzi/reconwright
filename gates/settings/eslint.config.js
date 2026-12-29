import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    linterOptions: { noInlineConfig: true },
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression",
          message: "import() can hide from the imports check what it loads.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "vitest",
              allowImportNames: [
                "afterAll",
                "afterEach",
                "beforeAll",
                "beforeEach",
                "describe",
                "expect",
                "test",
              ],
              message: '"vi" can load or replace code by a path that the imports check never sees.',
            },
          ],
        },
      ],
    },
  },
);
