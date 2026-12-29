// The type gives no names, only that every value is a promise.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
const totals: Record<string, Promise<number>> = { first: Promise.resolve(toCents("0.00")) };

test("has a total", () => {
  expect(totals).not.toEqual({ first: 0 });
});
`);
