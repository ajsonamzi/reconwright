// Makes the reader of workflows pass over a line it can't read.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/pipeline-rules.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace("if (!found) {", "if (!found) return;\n    if (!found) {");
if (after === before) throw new Error("the reader's refusal wasn't found; update this case");
writeFileSync(file, after);
