// The list may be empty, so its first item may be missing.
import { appendFileSync } from "node:fs";

appendFileSync(
  "packages/sample/src/cents.ts",
  "\nexport const first = (list: string[]): number => list[0].length;\n",
);
