// Turns a break into a change that makes no difference, as if the test had stopped noticing it.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/breaks/review-rules.json";
const before = readFileSync(file, "utf8");
const after = before.replace('"put":"MAX_LINES = 601"', '"put":"MAX_LINES = 600.0"');
if (after === before) throw new Error("the text to change wasn't found; update this case");
writeFileSync(file, after);
