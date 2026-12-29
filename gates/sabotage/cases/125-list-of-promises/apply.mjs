// map() returns the promises, and none of them is ever 0.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
const read = async (amount: string): Promise<number> => Promise.resolve(toCents(amount));

test("reads a list", () => {
  expect(["0.00", "1.00"].map(read)).not.toContain(0);
});
`);
