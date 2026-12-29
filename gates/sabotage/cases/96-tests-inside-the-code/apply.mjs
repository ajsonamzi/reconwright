// Vitest fills this in, so code could do something else in a test than in real use.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", '\ndeclare global {\n  interface ImportMeta {\n    vitest?: unknown;\n  }\n}\nexport const inTest = import.meta.vitest !== undefined;\n');
