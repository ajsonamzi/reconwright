// It runs while the second test waits, which has no assertion of its own but passes.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("reads zero", () => {\n  setTimeout(() => {\n    expect(toCents("0.00")).toBe(0);\n  }, 20);\n  expect(toCents("0.00")).toBe(0);\n});\ntest("checks nothing", async () => {\n  await new Promise((done) => setTimeout(done, 200));\n});\n');
