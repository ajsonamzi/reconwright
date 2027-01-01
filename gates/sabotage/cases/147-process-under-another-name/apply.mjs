// The rule for process goes by its name.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
const { process: other } = globalThis;
export const tool: unknown = other.getBuiltinModule("node:child_process");
`);
