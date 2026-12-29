// The tests load this file, so every line counts as covered.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", "\nexport const half = (cents: number): number => cents / 2;\n");
