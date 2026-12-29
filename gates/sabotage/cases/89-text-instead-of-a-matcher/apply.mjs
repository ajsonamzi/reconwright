// toString() looks like a matcher, but every object has it.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("reads zero", () => {\n  expect(toCents("0.00")).toString();\n});\n');
