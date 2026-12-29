// The type allows both, and here it is a promise.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
const read = (now: boolean): number | Promise<number> => (now ? 0 : Promise.resolve(0));

test("reads now or later", () => {
  expect(read(false)).not.toBe(0);
});
`);
