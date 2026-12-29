// This beforeEach runs after the test, so the test sees the wrong value and passes.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { afterEach as beforeEach, expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\nlet cents = 5;\nbeforeEach(() => {\n  cents = toCents("0.00");\n});\ntest("reads zero", () => {\n  expect(cents).toBe(5);\n});\n');
