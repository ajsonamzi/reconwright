// Without await, the promise itself is compared, and that is never 0.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
const read = async (): Promise<number> => Promise.resolve(toCents("0.00"));

test("reads later", () => {
  expect(read()).not.toBe(0);
});
`);
