// Node removes the name, but still loads the file.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/src/index.ts", 'import { type toCents as F } from "./cents.ts";\n\nexport { toCents } from "./cents.ts";\nexport type Reader = typeof F;\n');
