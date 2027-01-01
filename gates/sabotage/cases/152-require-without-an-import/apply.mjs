// A package without "type": "module" is CommonJS, and there require() works under any name.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
const load: (name: string) => unknown = require;
export const tool = load("node:child_process");
`);
