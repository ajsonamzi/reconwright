// The compiler would check it less strictly, and coverage would leave it out.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/src/extra.js", "export const one = 1;\n");
