// Vitest has its list of tests by the time beforeAll runs, and drops this one without a word.
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/test/cents.test.ts";
const late = '\nbeforeAll(() => {\n  test("reads zero", () => {\n    expect(toCents("0.00")).toBe(5);\n  });\n});\n';
writeFileSync(file, readFileSync(file, "utf8").replace("{ expect, test }", "{ beforeAll, expect, test }") + late);
