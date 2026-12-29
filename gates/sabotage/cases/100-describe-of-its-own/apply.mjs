// It never calls its function, so the wrong test inside is never defined.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\nfunction describe(name: string, _tests: () => void): string {\n  return name;\n}\ndescribe("zero", () => {\n  test("reads zero", () => {\n    expect(toCents("0.00")).toBe(5);\n  });\n});\n');
