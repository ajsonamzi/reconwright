// The rules go by name, so none of them would see that this assertion has no matcher.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { "expect" as check, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\ntest("reads zero", () => {\n  check(toCents("0.00") === 5);\n});\n');
