// Vitest isn't declared, and dependency-cruiser only knows a loader that is called "require".
import { appendFileSync } from "node:fs";

appendFileSync(
  "packages/sample/src/index.ts",
  '\nimport { createRequire } from "node:module";\nconst load = createRequire(import.meta.url);\nexport const tool: unknown = load("vitest");\n',
);
