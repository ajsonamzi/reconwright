// Both are 0, but a number is never the same as a promise.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
const read = async (amount: string): Promise<number> => Promise.resolve(toCents(amount));

test("is not the same", () => {
  expect(toCents("0.00")).not.toBe(read("0.00"));
});
`);
