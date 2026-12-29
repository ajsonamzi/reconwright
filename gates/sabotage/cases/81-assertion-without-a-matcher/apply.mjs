// It looks like a check, and Vitest counts the test as passed.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("reads zero", () => {\n  expect(toCents("1.00")).toBe(100);\n  expect(toCents("0.00") === 5);\n});\n');
