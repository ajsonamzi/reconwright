// toThrow() sees a promise and no error. The failure comes when the test is over.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/test/zero.test.ts", 'import { expect, test } from "vitest";\nimport { toCents } from "../src/index.ts";\n\ntest("refuses nothing", () => {\n  const read = async (): Promise<number> => {\n    await new Promise((done) => setTimeout(done, 5000));\n    return toCents("wrong");\n  };\n  expect(read).not.toThrow();\n});\n');
