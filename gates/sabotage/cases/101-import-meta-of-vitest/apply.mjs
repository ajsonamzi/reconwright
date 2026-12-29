// Vitest can fill this in, depending on its settings.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", '\ndeclare global {\n  interface ImportMeta {\n    vitest?: unknown;\n  }\n}\nexport const inTest = import.meta.vitest !== undefined;\n');
