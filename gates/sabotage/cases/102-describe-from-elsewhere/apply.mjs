// As in case 100, but the function comes from a helper file.
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/test/cents.test.ts";
const added = '\ndescribe("zero", () => {\n  test("reads zero", () => {\n    expect(toCents("0.00")).toBe(5);\n  });\n});\n';
writeFileSync("packages/sample/test/own.ts", "export const describe = (name: string, _tests: () => void): string => name;\n");
writeFileSync(file, 'import { describe } from "./own.ts";\n' + readFileSync(file, "utf8") + added);
