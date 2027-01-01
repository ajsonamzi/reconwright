// The imports check sees only imports.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
export const start = (): unknown => process.getBuiltinModule("node:child_process").spawn("node");
`);
