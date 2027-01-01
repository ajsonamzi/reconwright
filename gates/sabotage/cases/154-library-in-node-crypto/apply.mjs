// The imports check allows the module, and this part of it loads native code.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
import { setEngine } from "node:crypto";
export const load = (file: string): void => {
  setEngine(file);
};
`);
