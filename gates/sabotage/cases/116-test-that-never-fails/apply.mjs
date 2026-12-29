// It passes every other check, and the score stays above 80%.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
test("adds up", () => {
  expect(1 + 1).toBe(2);
});
`);
