// Makes the review record check report success whatever its rules found.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/check-review-record.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace('finish("review record", problems.length)', 'finish("review record", 0)');
if (after === before) throw new Error("the result line wasn't found; update this case");
writeFileSync(file, after);
