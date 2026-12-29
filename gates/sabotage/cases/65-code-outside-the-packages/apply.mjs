// These checks don't cover a gate script, so this would be product code that nothing tests.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", 'export * from "../../../gates/scripts/stub.mjs";\n');
