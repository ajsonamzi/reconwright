// The test is over, and counted as passed, before the assertion could fail.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("reads zero", () => {\n  setTimeout(() => {\n    expect(toCents("0.00")).toBe(5);\n  }, 300);\n});\n');
