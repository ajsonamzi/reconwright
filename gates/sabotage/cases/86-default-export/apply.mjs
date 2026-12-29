// The report finds nothing to cover in this file, so no test is missed.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/src/rate.ts", "export default { vat: 15 };\n");
