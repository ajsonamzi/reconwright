// No test imports this file.
import { writeFileSync } from "node:fs";

writeFileSync(
  "packages/sample/src/extra.ts",
  "export function half(n: number): number {\n  const result = n / 2;\n  return result;\n}\n",
);
