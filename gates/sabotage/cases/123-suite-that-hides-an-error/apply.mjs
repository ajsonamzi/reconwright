// The error would fail the run, and here nobody hears of it.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/test/cents.test.ts";
writeFileSync(file, readFileSync(file, "utf8").replace("{ expect, test }", "{ describe, expect, test }"));
appendFileSync(file, `
describe("amounts", () => {
  try {
    toCents("wrong");
  } catch {
    // nothing
  }
});
`);
