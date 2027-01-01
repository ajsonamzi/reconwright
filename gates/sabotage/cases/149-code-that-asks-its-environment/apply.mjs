// Then it could do the right thing in a test only. The rule holds in the tests too.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
test("runs in Vitest", () => {
  expect(process.env.VITEST).toBe("true");
});
`);
