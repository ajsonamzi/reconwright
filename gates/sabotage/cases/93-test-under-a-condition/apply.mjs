// The condition is false, so this wrong test never exists.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\nif (toCents("1.00") === 1) {\n  test("reads zero", () => {\n    expect(toCents("0.00")).toBe(5);\n  });\n}\n');
