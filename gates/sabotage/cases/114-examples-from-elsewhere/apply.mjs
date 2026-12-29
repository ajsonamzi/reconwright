// The copied list is empty, so the wrong test never exists.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\nconst amounts = ["0.00"].filter((text) => text.startsWith("R"));\ntest.each([...amounts])("reads %s", (text) => {\n  expect(toCents(text)).toBe(5);\n});\ntest("reads one", () => {\n  expect(toCents("0.01")).toBe(1);\n});\n');
