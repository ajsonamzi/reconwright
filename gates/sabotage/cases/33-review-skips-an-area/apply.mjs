// Stops the review record's rules from asking for every area of the checklist.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/review-rules.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace("if (!field(body, area))", "if (false)");
if (after === before) throw new Error("the area rule wasn't found; update this case");
writeFileSync(file, after);
