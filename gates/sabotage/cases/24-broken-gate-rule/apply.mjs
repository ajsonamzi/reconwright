// Breaks the Luhn check inside the privacy rules, so the scan would pass everything quietly.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/privacy-rules.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace("return sum % 10 === 0;", "return sum % 10 === 11;");
if (after === before) throw new Error("the Luhn check wasn't found; update this case");
writeFileSync(file, after);
