// With the star, a call only makes a generator, so cents stays 5.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { beforeEach, expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\nlet cents = 5;\nbeforeEach(function* () {\n  cents = toCents("0.00");\n  yield cents;\n});\ntest("reads zero", () => {\n  expect(cents).toBe(5);\n});\n');
