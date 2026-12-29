// Adds engine code before the check that tries its rules on many made-up inputs exists.
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("packages/core/src", { recursive: true });
writeFileSync("packages/core/src/index.ts", "export const add = (a: number, b: number) => a + b;\n");
