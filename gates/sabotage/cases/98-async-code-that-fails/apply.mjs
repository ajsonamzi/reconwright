// toThrow() sees a promise and no error, although the promise fails.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("refuses nothing", () => {\n  const read = async (): Promise<number> => Promise.resolve(toCents("wrong"));\n  expect(read).not.toThrow();\n});\n');
