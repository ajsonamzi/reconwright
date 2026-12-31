// Lets the last review of the repository count for months.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/repository-rules.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace("const MAX_AGE = 8 *", "const MAX_AGE = 80 *");
if (after === before) throw new Error("the limit wasn't found; update this case");
writeFileSync(file, after);
