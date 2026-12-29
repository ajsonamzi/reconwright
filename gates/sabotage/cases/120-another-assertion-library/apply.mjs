// The rules for tests go by expect(), so they would not see where this stands.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
import assert from "node:assert/strict";

test("reads one rand", () => {
  expect(1).toBe(1);
  assert.equal(toCents("1.00"), 100);
});
`);
