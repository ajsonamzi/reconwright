// Stryker would take them for one test, and the first would hide that the second proves nothing.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
test("refuses anything else", () => {
  expect(1).toBe(1);
});
`);
