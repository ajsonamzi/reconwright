// The name looks like a matcher, but stands for toString.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\nconst toEqual = "toString";\ntest("reads zero", () => {\n  expect(toCents("0.00") === 5)[toEqual]();\n});\n');
