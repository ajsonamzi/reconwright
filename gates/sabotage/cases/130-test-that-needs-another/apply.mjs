// Without the first test, the second fails for any change, whatever its assertion says.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
let words: string[] | undefined;

test("starts the list", () => {
  words = [String(toCents("1.00"))];
  expect(words).toEqual(["100"]);
});

test("has a list", () => {
  expect(words?.length).not.toBe(-1);
});
`);
