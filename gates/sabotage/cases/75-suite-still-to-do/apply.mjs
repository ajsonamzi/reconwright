// It holds no test, so a list of tests alone wouldn't show it.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\nimport { describe } from "vitest";\n\ndescribe.todo("reads zero");\n');
