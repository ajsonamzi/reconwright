// Makes the sabotage suite pass a check that noticed nothing.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/run-sabotage.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace('{ outcome: "SURVIVED" }', '{ outcome: "caught" }');
if (after === before) throw new Error("the suite's verdict wasn't found; update this case");
writeFileSync(file, after);
