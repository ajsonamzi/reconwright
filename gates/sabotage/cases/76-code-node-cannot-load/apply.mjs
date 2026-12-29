// Node can't run a decorator. Vite would rewrite it first, and the test would pass.
import { appendFileSync } from "node:fs";

appendFileSync(
  "packages/sample/src/cents.ts",
  `
const keep = (method: () => number, _context: unknown): (() => number) => method;

export class Purse {
  @keep
  cents(): number {
    return 1;
  }
}
`,
);
appendFileSync("packages/sample/test/cents.test.ts", `
import { Purse } from "../src/cents.ts";

test("holds a cent", () => {
  expect(new Purse().cents()).toBe(1);
});
`);
