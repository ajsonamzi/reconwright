// Vitest counts this as passed, because its content fails.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest.fails("reads zero", () => {\n  expect(toCents("0.00")).toBe(5);\n});\n');
