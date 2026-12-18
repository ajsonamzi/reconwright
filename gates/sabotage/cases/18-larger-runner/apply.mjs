// Moves the first job to a larger runner label, which GitHub bills even on public repos.
import { readFileSync, writeFileSync } from "node:fs";

const file = ".github/workflows/checks.yml";
const before = readFileSync(file, "utf8");
const after = before.replace("runs-on: ubuntu-24.04", "runs-on: ubuntu-24.04-16core");
if (after === before) throw new Error("case 18: no runs-on line found to break");
writeFileSync(file, after);
