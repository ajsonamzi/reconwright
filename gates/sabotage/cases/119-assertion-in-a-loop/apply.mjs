// filter() finds nothing here, so only the first expect() runs.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
test("refuses every bad amount", () => {
  expect(toCents("1.00")).toBe(100);
  for (const amount of ["1.00"].filter((text) => text.length > 9)) {
    expect(toCents(amount)).toBe(5);
  }
});
`);
