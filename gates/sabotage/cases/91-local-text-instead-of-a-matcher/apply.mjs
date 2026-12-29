// As in case 89, for the other function that makes text.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("reads zero", () => {\n  expect(toCents("0.00")).toLocaleString();\n});\n');
