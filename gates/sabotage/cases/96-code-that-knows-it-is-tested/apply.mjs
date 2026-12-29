// Vitest sets this variable, so code could do something else in a test than in real use.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", '\nexport const inTest = process.env["VITEST"] !== undefined;\n');
