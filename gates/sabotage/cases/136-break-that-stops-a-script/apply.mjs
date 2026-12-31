// Makes a break crash the script. Its test sees another exit code, so an assertion fails, but any test of
// that script would.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/breaks/check-review-record.json";
const before = readFileSync(file, "utf8");
const after = before.replace('"put":"base: \\"main\\""', '"put":"base: pull.no.such"');
if (after === before) throw new Error("the text to change wasn't found; update this case");
writeFileSync(file, after);
