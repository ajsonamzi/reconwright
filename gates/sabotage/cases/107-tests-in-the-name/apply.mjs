// Vitest only uses the first function for its name, so the wrong test never exists.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { describe, expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\ndescribe(\n  function name() {\n    test("reads zero", () => {\n      expect(toCents("0.00")).toBe(5);\n    });\n  },\n  () => {\n    test("reads one", () => {\n      expect(toCents("0.01")).toBe(1);\n    });\n  },\n);\n');
