// Makes a break throw an error inside the rule. The test fails, but nothing shows that its assertion can.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/breaks/review-rules.json";
const before = readFileSync(file, "utf8");
const after = before.replace('"put":"open > 1"', '"put":"open.no.such > 1"');
if (after === before) throw new Error("the text to change wasn't found; update this case");
writeFileSync(file, after);
