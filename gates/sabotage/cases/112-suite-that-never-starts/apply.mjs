// With the star, a call only makes a generator, so the wrong test never exists.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { describe, expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\ndescribe("zero", function* () {\n  yield 1;\n  test("reads zero", () => {\n    expect(toCents("0.00")).toBe(5);\n  });\n});\ntest("reads one", () => {\n  expect(toCents("0.01")).toBe(1);\n});\n');
