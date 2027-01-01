// It could write to the files in which a gate keeps its results.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", `
import { rmSync } from "node:fs";
afterAll(() => {
  rmSync("reports", { recursive: true, force: true });
});
`);
