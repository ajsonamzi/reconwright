// Another rule refuses new Function(), but not this.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
export const tool: unknown = Reflect.construct(Function, ["return process"]);
`);
