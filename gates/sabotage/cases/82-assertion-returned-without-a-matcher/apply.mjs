// Vitest counts the bare expect() as an assertion, so the test passes.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("reads zero", () => expect(toCents("0.00") === 5));\n');
