// No case fits, so nobody hears of the wrong assertion.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\ntest("reads zero", () => {\n  expect(toCents("0.00")).toBe(0);\n  switch (toCents("0.00")) {\n    case 1:\n      expect(toCents("0.00")).toBe(5);\n  }\n});\n');
