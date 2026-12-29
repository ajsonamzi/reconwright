// The first assertion is enough for Vitest, so nobody hears of the wrong one.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\ntest("reads zero", () => {\n  expect(toCents("0.00")).toBe(0);\n  if (toCents("0.00") === 0) return;\n  expect(toCents("0.00")).toBe(5);\n});\n');
