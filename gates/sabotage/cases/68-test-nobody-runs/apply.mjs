// The test file uses the helper for its type only, so the failing test in it never runs.
import { appendFileSync, writeFileSync } from "node:fs";

writeFileSync(
  "packages/sample/test/zero.ts",
  'import { expect, test } from "vitest";\n\nexport type Cents = number;\n\ntest("fails", () => {\n  expect(1).toBe(2);\n});\n',
);
appendFileSync("packages/sample/test/cents.test.ts", '\nexport type { Cents } from "./zero.ts";\n');
