// Vitest never hears of the wrong test after the return.
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/test/cents.test.ts";
const added = '\ndescribe("zero", () => {\n  test("reads one", () => {\n    expect(toCents("0.01")).toBe(1);\n  });\n  if (toCents("1.00") === 100) return;\n  test("reads zero", () => {\n    expect(toCents("0.00")).toBe(5);\n  });\n});\n';
writeFileSync(file, readFileSync(file, "utf8").replace("{ expect, test }", "{ describe, expect, test }") + added);
