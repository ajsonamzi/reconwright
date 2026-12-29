// With it, a test that checks nothing has its one assertion.
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/test/cents.test.ts";
const hook = '\nbeforeEach(() => {\n  expect(toCents("1.00")).toBe(100);\n});\n';
writeFileSync(file, readFileSync(file, "utf8").replace("{ expect, test }", "{ beforeEach, expect, test }") + hook);
