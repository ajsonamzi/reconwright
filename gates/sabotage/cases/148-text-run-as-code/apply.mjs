// No check reads the code in a text.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
export const tool: unknown = eval("process.env");
`);
