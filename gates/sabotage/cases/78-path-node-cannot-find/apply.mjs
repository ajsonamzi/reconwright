// The compiler reads "./cents.js" as cents.ts. A file that only passes things on has no line to cover,
// so the unit tests can't be relied on to load it.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/src/index.ts", 'export { toCents } from "./cents.js";\n');
