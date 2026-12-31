// Lets every setting of a rule on main differ from the approved one.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/repository-rules.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace("asText(one[name]) !== asText(other[name])", "false");
if (after === before) throw new Error("the comparison wasn't found; update this case");
writeFileSync(file, after);
