// Adds engine code before the L2 code checks exist.
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("packages/core/src", { recursive: true });
writeFileSync("packages/core/src/index.ts", "export const add = (a: number, b: number) => a + b;\n");
