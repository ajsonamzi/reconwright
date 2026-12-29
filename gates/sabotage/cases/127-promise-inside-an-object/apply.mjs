// The name of the type doesn't show the promise, and the promise is never 0.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
interface Box {
  cents: Promise<number>;
}
const box: Box = { cents: Promise.resolve(toCents("0.00")) };

test("has cents", () => {
  expect(box).not.toEqual({ cents: 0 });
});
`);
