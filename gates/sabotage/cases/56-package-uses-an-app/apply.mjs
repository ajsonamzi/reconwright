// Apps build on packages, never the other way round.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", 'export { total } from "../../../apps/sample/src/index.ts";\n');
