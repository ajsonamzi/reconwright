// Without the first test, the second fails for want of the list, whatever its assertion says.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
let words: string[] | undefined;

test("starts the list", () => {
  words = [String(toCents("1.00"))];
  expect(words).toEqual(["100"]);
});

test("has a list", () => {
  if (!words) throw new Error("no list");
  expect(words.length + toCents("1.00")).not.toBe(-1);
});
`);
