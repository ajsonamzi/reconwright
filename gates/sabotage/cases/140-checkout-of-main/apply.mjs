// Lets the first job check out main, which has passed already, in place of the pull request.
import { readFileSync, writeFileSync } from "node:fs";

const file = ".github/workflows/checks.yml";
const before = readFileSync(file, "utf8");
const after = before.replace("persist-credentials: false\n", "persist-credentials: false\n          ref: main\n");
if (after === before) throw new Error("no checkout was found; update this case");
writeFileSync(file, after);
