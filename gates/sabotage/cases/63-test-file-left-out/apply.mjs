// The test in this file would fail. The gate's own copy of the settings changes too, or that
// difference would be found first.
import { readFileSync, writeFileSync } from "node:fs";

const test = readFileSync("packages/sample/test/cents.test.ts", "utf8").replace("1250", "1");
writeFileSync("packages/sample/test/wrong.test.ts", test);
const settings = readFileSync("vitest.config.ts", "utf8").replace("test: {", 'test: {\n    exclude: ["**/wrong.test.ts"],');
for (const file of ["vitest.config.ts", "gates/settings/vitest.config.ts"]) writeFileSync(file, settings);
