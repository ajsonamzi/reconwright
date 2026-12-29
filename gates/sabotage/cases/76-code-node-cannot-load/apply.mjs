// The compiler and Vite read "./cents.js" as cents.ts, but Node doesn't.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/src/index.ts", 'export { toCents } from "./cents.js";\n');
