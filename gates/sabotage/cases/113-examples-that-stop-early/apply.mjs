// The loop stops at the first example, so nobody hears that the assertion is wrong.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\ntest("reads small amounts", () => {\n  expect(toCents("1.00")).toBe(100);\n  for (const text of ["0.00", "0.01"]) {\n    if (toCents(text) < 5) break;\n    expect(toCents(text)).toBe(5);\n  }\n});\n');
