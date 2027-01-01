// It leads to process as well.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
export const tool: unknown = global.process.getBuiltinModule("node:child_process");
`);
