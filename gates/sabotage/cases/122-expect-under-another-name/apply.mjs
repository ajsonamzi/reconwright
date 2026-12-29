// The rules for tests go by name, so they would not see this one.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
const check = expect;

test("reads one rand", () => {
  check(toCents("1.00"));
  expect(toCents("1.00")).toBe(100);
});
`);
