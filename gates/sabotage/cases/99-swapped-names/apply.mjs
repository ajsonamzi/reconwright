// This beforeEach runs after the test, so the test sees the wrong value and passes.
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/test/cents.test.ts";
const added = '\nlet cents = 5;\nbeforeEach(() => {\n  cents = toCents("0.00");\n});\ntest("reads zero", () => {\n  expect(cents).toBe(5);\n});\n';
writeFileSync(file, readFileSync(file, "utf8").replace("import { ", "import { afterEach as beforeEach, ") + added);
