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
        {
          selector:
            ":function:not(CallExpression:matches([callee.name='describe'], [callee.callee.object.name='describe']) > :function) :matches(CallExpression[callee.name=/^(?:test|describe)$/], MemberExpression[object.name=/^(?:test|describe)$/])",
          message:
            "Vitest silently leaves out a test that is defined too late, so define it at the top of the file or directly in describe().",
        },
        {
          selector:
            "ExpressionStatement > CallExpression:matches([callee.name='expect'], [callee.object.name='expect'][callee.property.name=/^(?:soft|poll)$/])",
          message: "expect() checks nothing until a matcher such as toBe() follows it.",
        },
        {
          selector:
            "ImportDeclaration[source.value='vitest'] > ImportSpecifier[local.name!=/^(?:(?:after|before)(?:All|Each)|describe|expect|test)$/]",
          message: "Use Vitest's functions by their own names, because these rules go by name.",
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
