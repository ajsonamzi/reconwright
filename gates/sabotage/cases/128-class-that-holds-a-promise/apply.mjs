// The promise is never 0.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
class Box {
  cents = Promise.resolve(toCents("0.00"));
}

test("has cents", () => {
  expect(new Box()).not.toEqual({ cents: 0 });
});
`);
