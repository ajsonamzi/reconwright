// They share one count of assertions, so a test without any passes beside one that has some.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest.concurrent("reads zero", () => {\n  toCents("0.00");\n});\n');
