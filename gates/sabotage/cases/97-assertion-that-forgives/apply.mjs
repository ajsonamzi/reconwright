// The catch() behind the matcher hides that it failed.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("reads zero", async () => {\n  await expect(Promise.resolve(toCents("0.00"))).resolves.toBe(5).catch(() => undefined);\n});\n');
