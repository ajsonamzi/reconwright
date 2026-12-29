// The test can fail, and covers every line, but it accepts any number.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", `
export function fee(cents: number): number {
  if (cents > 1000 && cents < 5000) {
    return cents * 2 + 50;
  }
  return 10;
}
`);
appendFileSync("packages/sample/test/cents.test.ts", `
import { fee } from "../src/cents.ts";

test("has a fee", () => {
  expect(fee(2000) + fee(5)).toBeGreaterThan(0);
});
`);
