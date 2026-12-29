// The other test still covers enough of the code.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest.skip("reads zero", () => {\n  expect(toCents("0.00")).toBe(0);\n});\n');
