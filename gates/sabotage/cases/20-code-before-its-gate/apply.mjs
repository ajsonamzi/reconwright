// Adds engine code before the check that tests its tests exists.
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("packages/core/src", { recursive: true });
writeFileSync("packages/core/src/index.ts", "export const add = (a: number, b: number) => a + b;\n");
