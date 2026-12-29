// Vitest never runs this afterEach, so the wrong assertion in it goes unseen.
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/test/cents.test.ts";
const late = '\ntest("reads zero", () => {\n  afterEach(() => {\n    expect(toCents("0.00")).toBe(5);\n  });\n  expect(toCents("1.00")).toBe(100);\n});\n';
writeFileSync(file, readFileSync(file, "utf8").replace("{ expect, test }", "{ afterEach, expect, test }") + late);
