// Makes a gate test fail by itself, so that it would seem to notice every break.
import { readFileSync, writeFileSync } from "node:fs";

const file = ".claude/skills/review-pr/checklist.md";
const before = readFileSync(file, "utf8");
const after = before.replace("## Operations", "## Other things");
if (after === before) throw new Error("the text to change wasn't found; update this case");
writeFileSync(file, after);
