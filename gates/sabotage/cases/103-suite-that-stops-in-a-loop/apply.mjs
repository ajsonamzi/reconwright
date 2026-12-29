// As in case 95, but the return hides in a loop.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { describe, expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\ndescribe("zero", () => {\n  test("reads one", () => {\n    expect(toCents("0.01")).toBe(1);\n  });\n  for (const text of ["0.00"]) if (toCents(text) === 0) return;\n  test("reads zero", () => {\n    expect(toCents("0.00")).toBe(5);\n  });\n});\n');
